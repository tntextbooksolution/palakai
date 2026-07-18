import React, { useState, useEffect, useCallback } from 'react';
import {
  ToolType,
  WhiteboardElement,
  CanvasState,
  ElementStyle,
} from './types';
import TopBar from './components/TopBar';
import Toolbar from './components/Toolbar';
import PropertiesPanel from './components/PropertiesPanel';
import BottomBar from './components/BottomBar';
import HelpModal from './components/HelpModal';
import CanvasContainer from './components/CanvasContainer';
import { drawArrowHead } from './utils/geometry';

export default function App() {
  // --- 1. Global Board State ---
  const [boardName, setBoardName] = useState<string>(() => {
    return localStorage.getItem('whiteboard_board_name') || 'Project Whiteboard';
  });

  const [elements, setElements] = useState<WhiteboardElement[]>(() => {
    try {
      const saved = localStorage.getItem('whiteboard_elements');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);

  const [activeTool, setActiveTool] = useState<ToolType>('select');

  const [canvasState, setCanvasState] = useState<CanvasState>(() => {
    try {
      const saved = localStorage.getItem('whiteboard_canvas_state');
      const parsed = saved ? JSON.parse(saved) : null;
      return {
        zoom: parsed?.zoom || 1.0,
        offsetX: parsed?.offsetX || window.innerWidth / 2,
        offsetY: parsed?.offsetY || window.innerHeight / 2,
        gridEnabled: parsed?.gridEnabled !== undefined ? parsed.gridEnabled : true,
        gridSize: parsed?.gridSize || 20,
        snapToGrid: parsed?.snapToGrid !== undefined ? parsed.snapToGrid : false,
        gridType: parsed?.gridType || 'dots',
        theme: parsed?.theme || 'light',
      };
    } catch {
      return {
        zoom: 1.0,
        offsetX: window.innerWidth / 2,
        offsetY: window.innerHeight / 2,
        gridEnabled: true,
        gridSize: 20,
        snapToGrid: false,
        gridType: 'dots',
        theme: 'light',
      };
    }
  });

  const [defaultStyle, setDefaultStyle] = useState<ElementStyle>(() => {
    try {
      const saved = localStorage.getItem('whiteboard_default_style');
      return saved
        ? JSON.parse(saved)
        : {
            strokeColor: '#000000',
            fillColor: '#3b82f6',
            strokeWidth: 2,
            strokeStyle: 'solid',
            fillStyle: 'none',
            opacity: 1.0,
            fontSize: 18,
            fontFamily: 'sans',
            stickyColor: '#fef08a',
          };
    } catch {
      return {
        strokeColor: '#000000',
        fillColor: '#3b82f6',
        strokeWidth: 2,
        strokeStyle: 'solid',
        fillStyle: 'none',
        opacity: 1.0,
        fontSize: 18,
        fontFamily: 'sans',
        stickyColor: '#fef08a',
      };
    }
  });

  // Cursor coordinates tracking
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);

  // Help modal toggle
  const [isHelpOpen, setIsHelpOpen] = useState(false);

  // Sticky drawing tools state (keeps active after drawing instead of resetting to 'select')
  const [lockedTools, setLockedTools] = useState<string[]>([]);

  const toggleToolLock = useCallback((tool: ToolType) => {
    setLockedTools((prev) =>
      prev.includes(tool) ? prev.filter((t) => t !== tool) : [...prev, tool]
    );
  }, []);

  // --- 2. Undo & Redo Stacks ---
  const [undoStack, setUndoStack] = useState<WhiteboardElement[][]>([]);
  const [redoStack, setRedoStack] = useState<WhiteboardElement[][]>([]);

  // --- 3. LocalStorage Auto-Saves ---
  useEffect(() => {
    localStorage.setItem('whiteboard_elements', JSON.stringify(elements));
  }, [elements]);

  useEffect(() => {
    localStorage.setItem('whiteboard_canvas_state', JSON.stringify(canvasState));
    // Apply HTML theme class
    if (canvasState.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [canvasState]);

  useEffect(() => {
    localStorage.setItem('whiteboard_board_name', boardName);
  }, [boardName]);

  useEffect(() => {
    localStorage.setItem('whiteboard_default_style', JSON.stringify(defaultStyle));
  }, [defaultStyle]);

  // --- 4. History Register Actions ---
  const registerAction = useCallback((before: WhiteboardElement[], after: WhiteboardElement[]) => {
    if (JSON.stringify(before) === JSON.stringify(after)) return;
    setUndoStack((prev) => [...prev, before]);
    setRedoStack([]); // Clear redo stack on new action
  }, []);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [...prev, elements]);
    setElements(previous);
    setSelectedElementId(null);
  }, [undoStack, elements]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((prev) => prev.slice(0, -1));
    setUndoStack((prev) => [...prev, elements]);
    setElements(next);
    setSelectedElementId(null);
  }, [redoStack, elements]);

  // --- 5. Selected Element Modifiers ---
  const handleStyleChange = (newStyle: Partial<ElementStyle>) => {
    const updatedStyle = { ...defaultStyle, ...newStyle };
    setDefaultStyle(updatedStyle);

    if (selectedElementId) {
      const startElements = JSON.stringify(elements);
      const updatedElements = elements.map((el) => {
        if (el.id === selectedElementId) {
          return {
            ...el,
            style: { ...el.style, ...newStyle },
          };
        }
        return el;
      });
      setElements(updatedElements);
      registerAction(JSON.parse(startElements), updatedElements);
    }
  };

  const handleDeleteSelected = useCallback(() => {
    if (!selectedElementId) return;
    const startElements = [...elements];
    const updated = elements.filter((el) => el.id !== selectedElementId);
    setElements(updated);
    registerAction(startElements, updated);
    setSelectedElementId(null);
  }, [selectedElementId, elements, registerAction]);

  const handleOrderElement = (direction: 'front' | 'back') => {
    if (!selectedElementId) return;
    const startElements = [...elements];
    const index = elements.findIndex((el) => el.id === selectedElementId);
    if (index === -1) return;

    const updated = [...elements];
    const [target] = updated.splice(index, 1);

    if (direction === 'front') {
      updated.push(target); // move to top z-index (end of array)
    } else {
      updated.unshift(target); // move to bottom z-index (start of array)
    }

    setElements(updated);
    registerAction(startElements, updated);
  };

  const handleToggleLock = () => {
    if (!selectedElementId) return;
    const startElements = [...elements];
    const updated = elements.map((el) => {
      if (el.id === selectedElementId) {
        return {
          ...el,
          isLocked: !el.isLocked,
        };
      }
      return el;
    });
    setElements(updated);
    registerAction(startElements, updated);
  };

  const handleClearBoard = () => {
    const startElements = [...elements];
    setElements([]);
    registerAction(startElements, []);
    setSelectedElementId(null);
  };

  // --- 6. File Imports ---
  const handleImportJSON = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    const file = files[0];
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target?.result as string);
        if (Array.isArray(parsed)) {
          const startElements = [...elements];
          setElements(parsed);
          registerAction(startElements, parsed);
          setSelectedElementId(null);
          // Set board name from file name minus extension
          const parsedName = file.name.replace(/\.[^/.]+$/, '');
          setBoardName(parsedName);
        } else if (parsed && Array.isArray(parsed.elements)) {
          const startElements = [...elements];
          setElements(parsed.elements);
          registerAction(startElements, parsed.elements);
          setSelectedElementId(null);
          if (parsed.name) setBoardName(parsed.name);
        } else {
          alert('Invalid whiteboard JSON format.');
        }
      } catch {
        alert('Failed to parse file. Make sure it is a valid JSON document.');
      }
    };
    reader.readAsText(file);
    e.target.value = ''; // clear input
  };

  // --- 7. File Exports ---
  const handleExportJSON = () => {
    const backup = {
      name: boardName,
      updatedAt: new Date().toISOString(),
      elements,
    };
    const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(backup, null, 2));
    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute('href', dataStr);
    dlAnchorElem.setAttribute('download', `${boardName.toLowerCase().replace(/\s+/g, '_')}_board.json`);
    dlAnchorElem.click();
  };

  // --- 8. Complex Image Exports (PNG, JPG, SVG) ---
  const handleExportImage = (format: 'png' | 'jpg' | 'svg') => {
    if (elements.length === 0) {
      alert('The board is empty. Draw some shapes or lines before exporting.');
      return;
    }

    // 1. Calculate Bounding Box of all drawing elements
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    elements.forEach((el) => {
      if (el.type === 'pen' || el.type === 'pencil' || el.type === 'highlighter') {
        el.points?.forEach((pt) => {
          if (pt.x < minX) minX = pt.x;
          if (pt.x > maxX) maxX = pt.x;
          if (pt.y < minY) minY = pt.y;
          if (pt.y > maxY) maxY = pt.y;
        });
      } else {
        const left = el.x;
        const right = el.x + el.width;
        const top = el.y;
        const bottom = el.y + el.height;

        if (left < minX) minX = left;
        if (right > maxX) maxX = right;
        if (top < minY) minY = top;
        if (bottom > maxY) maxY = bottom;
      }
    });

    // Add extra padding margin to exported view
    const padding = 40;
    minX -= padding;
    minY -= padding;
    maxX += padding;
    maxY += padding;

    const exportW = maxX - minX;
    const exportH = maxY - minY;

    // --- SVG Vector Export Pipeline ---
    if (format === 'svg') {
      let svgContent = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${exportW} ${exportH}" width="${exportW}" height="${exportH}">\n`;

      // Apply background color based on theme
      const bgCol = canvasState.theme === 'dark' ? '#121212' : '#f8fafc';
      svgContent += `  <rect x="${minX}" y="${minY}" width="${exportW}" height="${exportH}" fill="${bgCol}" />\n`;

      elements.forEach((el) => {
        const center = { x: el.x + el.width / 2, y: el.y + el.height / 2 };
        const deg = (el.rotation * 180) / Math.PI;

        let strokeAttr = `stroke="${el.style.strokeColor}" stroke-width="${el.style.strokeWidth}"`;
        if (el.style.strokeStyle === 'dashed') {
          strokeAttr += ` stroke-dasharray="${el.style.strokeWidth * 3},${el.style.strokeWidth * 3}"`;
        } else if (el.style.strokeStyle === 'dotted') {
          strokeAttr += ` stroke-dasharray="${el.style.strokeWidth},${el.style.strokeWidth * 2}"`;
        }

        let fillAttr = 'fill="none"';
        if (el.style.fillStyle === 'solid') {
          fillAttr = `fill="${el.style.fillColor}"`;
        } else if (el.style.fillStyle === 'semi') {
          fillAttr = `fill="${el.style.fillColor}" fill-opacity="0.3"`;
        }

        const opAttr = el.style.opacity !== 1.0 ? ` opacity="${el.style.opacity}"` : '';

        // Wrap rotated element inside an SVG transform group
        const hasRot = Math.abs(el.rotation) > 0.01;
        if (hasRot) {
          svgContent += `  <g transform="rotate(${deg} ${center.x} ${center.y})"${opAttr}>\n`;
        } else if (opAttr) {
          svgContent += `  <g${opAttr}>\n`;
        }

        switch (el.type) {
          case 'rectangle':
            svgContent += `    <rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" ${fillAttr} ${strokeAttr} />\n`;
            break;
          case 'circle':
            svgContent += `    <ellipse cx="${center.x}" cy="${center.y}" rx="${Math.abs(el.width / 2)}" ry="${Math.abs(el.height / 2)}" ${fillAttr} ${strokeAttr} />\n`;
            break;
          case 'diamond': {
            const pts = `${center.x},${el.y} ${el.x + el.width},${center.y} ${center.x},${el.y + el.height} ${el.x},${center.y}`;
            svgContent += `    <polygon points="${pts}" ${fillAttr} ${strokeAttr} />\n`;
            break;
          }
          case 'triangle': {
            const pts = `${center.x},${el.y} ${el.x},${el.y + el.height} ${el.x + el.width},${el.y + el.height}`;
            svgContent += `    <polygon points="${pts}" ${fillAttr} ${strokeAttr} />\n`;
            break;
          }
          case 'line':
            svgContent += `    <line x1="${el.x}" y1="${el.y}" x2="${el.x + el.width}" y2="${el.y + el.height}" ${strokeAttr} />\n`;
            break;
          case 'arrow': {
            svgContent += `    <line x1="${el.x}" y1="${el.y}" x2="${el.x + el.width}" y2="${el.y + el.height}" ${strokeAttr} />\n`;
            // Draw arrow head as small polygon
            const angle = Math.atan2(el.height, el.width);
            const size = el.style.strokeWidth * 3 + 6;
            const tx = el.x + el.width;
            const ty = el.y + el.height;
            const ap1x = tx - size * Math.cos(angle - Math.PI / 6);
            const ap1y = ty - size * Math.sin(angle - Math.PI / 6);
            const ap2x = tx - size * Math.cos(angle + Math.PI / 6);
            const ap2y = ty - size * Math.sin(angle + Math.PI / 6);
            svgContent += `    <polygon points="${tx},${ty} ${ap1x},${ap1y} ${ap2x},${ap2y}" fill="${el.style.strokeColor}" />\n`;
            break;
          }
          case 'sticky': {
            const r = 8;
            const stickyCol = el.style.stickyColor || '#fef08a';
            svgContent += `    <rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="${r}" fill="${stickyCol}" stroke="rgba(0,0,0,0.1)" />\n`;
            if (el.text) {
              svgContent += `    <text x="${center.x}" y="${center.y}" font-family="sans-serif" font-size="${el.style.fontSize}" fill="#171717" text-anchor="middle" dominant-baseline="middle">${el.text}</text>\n`;
            }
            break;
          }
          case 'text': {
            if (el.text) {
              const lines = el.text.split('\n');
              const fontName = el.style.fontFamily === 'serif' ? 'Georgia, serif' : el.style.fontFamily === 'mono' ? 'monospace' : 'sans-serif';
              lines.forEach((line, index) => {
                svgContent += `    <text x="${el.x}" y="${el.y + index * (el.style.fontSize * 1.3)}" font-family="${fontName}" font-size="${el.style.fontSize}" fill="${el.style.strokeColor}" dominant-baseline="text-before-edge">${line}</text>\n`;
              });
            }
            break;
          }
          case 'pen':
          case 'pencil':
          case 'highlighter': {
            if (el.points && el.points.length > 0) {
              let pathD = `M ${el.points[0].x} ${el.points[0].y}`;
              for (let i = 1; i < el.points.length - 1; i++) {
                const xc = (el.points[i].x + el.points[i + 1].x) / 2;
                const yc = (el.points[i].y + el.points[i + 1].y) / 2;
                pathD += ` Q ${el.points[i].x} ${el.points[i].y} ${xc} ${yc}`;
              }
              if (el.points.length > 1) {
                const last = el.points[el.points.length - 1];
                pathD += ` L ${last.x} ${last.y}`;
              }

              const hlOp = el.type === 'highlighter' ? ' stroke-opacity="0.4"' : '';
              svgContent += `    <path d="${pathD}" fill="none" ${strokeAttr} stroke-linecap="round" stroke-linejoin="round"${hlOp} />\n`;
            }
            break;
          }
        }

        if (hasRot || opAttr) {
          svgContent += `  </g>\n`;
        }
      });

      svgContent += `</svg>`;

      const dataStr = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgContent);
      const dlAnchorElem = document.createElement('a');
      dlAnchorElem.setAttribute('href', dataStr);
      dlAnchorElem.setAttribute('download', `${boardName.toLowerCase().replace(/\s+/g, '_')}_export.svg`);
      dlAnchorElem.click();
      return;
    }

    // --- PNG & JPG Render Export Pipeline ---
    const tempCanvas = document.createElement('canvas');
    const scale = 2; // Export at 2x resolution for ultra sharp graphics
    tempCanvas.width = exportW * scale;
    tempCanvas.height = exportH * scale;

    const ctx = tempCanvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(scale, scale);

    // Apply Solid Background color
    if (format === 'jpg') {
      ctx.fillStyle = '#ffffff'; // JPG expects white background
      ctx.fillRect(0, 0, exportW, exportH);
    } else if (canvasState.theme === 'dark') {
      ctx.fillStyle = '#121212'; // Dark mode transparent-PNG matches theme background
      ctx.fillRect(0, 0, exportW, exportH);
    }

    // Translate context relative to bounds offset
    ctx.translate(-minX, -minY);

    // Draw elements
    elements.forEach((el) => {
      ctx.save();
      ctx.globalAlpha = el.style.opacity;

      const center = { x: el.x + el.width / 2, y: el.y + el.height / 2 };

      ctx.translate(center.x, center.y);
      ctx.rotate(el.rotation);
      ctx.translate(-center.x, -center.y);

      ctx.strokeStyle = el.style.strokeColor;
      ctx.lineWidth = el.style.strokeWidth;
      ctx.fillStyle = el.style.fillColor;

      if (el.style.strokeStyle === 'dashed') {
        ctx.setLineDash([el.style.strokeWidth * 3, el.style.strokeWidth * 3]);
      } else if (el.style.strokeStyle === 'dotted') {
        ctx.setLineDash([el.style.strokeWidth, el.style.strokeWidth * 2]);
      } else {
        ctx.setLineDash([]);
      }

      switch (el.type) {
        case 'rectangle': {
          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') ctx.globalAlpha = el.style.opacity * 0.3;
            ctx.fillRect(el.x, el.y, el.width, el.height);
            ctx.restore();
          }
          ctx.strokeRect(el.x, el.y, el.width, el.height);
          break;
        }
        case 'circle': {
          ctx.beginPath();
          ctx.ellipse(center.x, center.y, Math.abs(el.width / 2), Math.abs(el.height / 2), 0, 0, Math.PI * 2);
          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') ctx.globalAlpha = el.style.opacity * 0.3;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case 'diamond': {
          ctx.beginPath();
          ctx.moveTo(center.x, el.y);
          ctx.lineTo(el.x + el.width, center.y);
          ctx.lineTo(center.x, el.y + el.height);
          ctx.lineTo(el.x, center.y);
          ctx.closePath();
          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') ctx.globalAlpha = el.style.opacity * 0.3;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case 'triangle': {
          ctx.beginPath();
          ctx.moveTo(center.x, el.y);
          ctx.lineTo(el.x, el.y + el.height);
          ctx.lineTo(el.x + el.width, el.y + el.height);
          ctx.closePath();
          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') ctx.globalAlpha = el.style.opacity * 0.3;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case 'line':
        case 'arrow': {
          ctx.beginPath();
          ctx.moveTo(el.x, el.y);
          ctx.lineTo(el.x + el.width, el.y + el.height);
          ctx.stroke();

          if (el.type === 'arrow') {
            ctx.save();
            ctx.fillStyle = el.style.strokeColor;
            drawArrowHead(
              ctx,
              { x: el.x, y: el.y },
              { x: el.x + el.width, y: el.y + el.height },
              el.style.strokeWidth * 3 + 6
            );
            ctx.restore();
          }
          break;
        }
        case 'sticky': {
          const stickyColor = el.style.stickyColor || '#fef08a';
          ctx.fillStyle = stickyColor;
          ctx.beginPath();
          ctx.roundRect(el.x, el.y, el.width, el.height, 8);
          ctx.fill();

          ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
          ctx.lineWidth = 1;
          ctx.stroke();

          if (el.text) {
            ctx.fillStyle = '#171717';
            ctx.font = `500 ${el.style.fontSize}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            const words = el.text.split(' ');
            const lines: string[] = [];
            let currentLine = '';
            const maxWidth = el.width - 20;

            words.forEach((word) => {
              const testLine = currentLine ? currentLine + ' ' + word : word;
              if (ctx.measureText(testLine).width > maxWidth && currentLine) {
                lines.push(currentLine);
                currentLine = word;
              } else {
                currentLine = testLine;
              }
            });
            if (currentLine) lines.push(currentLine);

            const lineHeight = el.style.fontSize * 1.25;
            const startY = center.y - (lines.length * lineHeight) / 2 + lineHeight / 2;

            lines.forEach((line, index) => {
              ctx.fillText(line, center.x, startY + index * lineHeight);
            });
          }
          break;
        }
        case 'text': {
          if (el.text) {
            ctx.fillStyle = el.style.strokeColor;
            const fontName = el.style.fontFamily === 'serif' ? 'Georgia, serif' : el.style.fontFamily === 'mono' ? 'JetBrains Mono, monospace' : 'Inter, sans-serif';
            ctx.font = `${el.style.fontSize}px ${fontName}`;
            ctx.textBaseline = 'top';

            const lines = el.text.split('\n');
            const lineHeight = el.style.fontSize * 1.3;
            lines.forEach((line, idx) => {
              ctx.fillText(line, el.x, el.y + idx * lineHeight);
            });
          }
          break;
        }
        case 'pen':
        case 'pencil':
        case 'highlighter': {
          if (el.points && el.points.length > 0) {
            ctx.beginPath();
            ctx.moveTo(el.points[0].x, el.points[0].y);
            for (let i = 1; i < el.points.length - 1; i++) {
              const xc = (el.points[i].x + el.points[i + 1].x) / 2;
              const yc = (el.points[i].y + el.points[i + 1].y) / 2;
              ctx.quadraticCurveTo(el.points[i].x, el.points[i].y, xc, yc);
            }
            if (el.points.length > 1) {
              const last = el.points[el.points.length - 1];
              ctx.lineTo(last.x, last.y);
            }
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (el.type === 'highlighter') {
              ctx.save();
              ctx.globalCompositeOperation = 'multiply';
              ctx.globalAlpha = 0.4;
              ctx.stroke();
              ctx.restore();
            } else {
              ctx.stroke();
            }
          }
          break;
        }
      }
      ctx.restore();
    });

    // Create Download Link
    const mime = format === 'jpg' ? 'image/jpeg' : 'image/png';
    const ext = format === 'jpg' ? 'jpg' : 'png';
    const url = tempCanvas.toDataURL(mime);

    const dlAnchorElem = document.createElement('a');
    dlAnchorElem.setAttribute('href', url);
    dlAnchorElem.setAttribute('download', `${boardName.toLowerCase().replace(/\s+/g, '_')}_export.${ext}`);
    dlAnchorElem.click();
  };

  // --- 9. Keyboard Shortcuts & Key Listeners ---
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Defer if user is typing in forms, textareas, inputs
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        (document.activeElement as HTMLElement)?.isContentEditable
      ) {
        return;
      }

      const key = e.key.toLowerCase();

      // Undo: Ctrl + Z
      if (key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleUndo();
        return;
      }

      // Redo: Ctrl + Y
      if (key === 'y' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        handleRedo();
        return;
      }

      // Delete/Backspace
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        handleDeleteSelected();
        return;
      }

      // Shortcuts mapper to tools
      switch (key) {
        case 'v':
        case 's':
          setActiveTool('select');
          break;
        case 'p':
          if (e.shiftKey) {
            setActiveTool('pencil');
          } else {
            setActiveTool('pen');
          }
          break;
        case 'h':
          setActiveTool('highlighter');
          break;
        case 'k':
          setActiveTool('laser');
          break;
        case 'e':
          setActiveTool('eraser');
          break;
        case 't':
          if (e.shiftKey) {
            setActiveTool('triangle');
          } else {
            setActiveTool('text');
          }
          break;
        case 'n':
          setActiveTool('sticky');
          break;
        case 'r':
          setActiveTool('rectangle');
          break;
        case 'o':
          setActiveTool('circle');
          break;
        case 'l':
          setActiveTool('line');
          break;
        case 'a':
          setActiveTool('arrow');
          break;
        case 'd':
          setActiveTool('diamond');
          break;
        case '?':
          setIsHelpOpen(true);
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [elements, selectedElementId, activeTool, handleUndo, handleRedo, handleDeleteSelected]);

  // Selected Whiteboard object
  const selectedElement = elements.find((el) => el.id === selectedElementId) || null;

  return (
    <div className="flex flex-col w-screen h-screen overflow-hidden bg-neutral-50 dark:bg-neutral-950 text-neutral-800 dark:text-neutral-100 font-sans">
      {/* Top Controls Header */}
      <TopBar
        boardName={boardName}
        setBoardName={setBoardName}
        canUndo={undoStack.length > 0}
        canRedo={redoStack.length > 0}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClear={handleClearBoard}
        onImportJSON={handleImportJSON}
        onExportJSON={handleExportJSON}
        onExportImage={handleExportImage}
        theme={canvasState.theme}
        setTheme={(theme) => setCanvasState((prev) => ({ ...prev, theme }))}
        onOpenHelp={() => setIsHelpOpen(true)}
      />

      {/* Main Workspace Body */}
      <div className="flex-1 flex relative overflow-hidden">
        {/* Floating vertical tool selection bar (floats inside relative parent, on left md:left-6, on mobile top-16) */}
        <Toolbar
          activeTool={activeTool}
          setActiveTool={setActiveTool}
          lockedTools={lockedTools}
          toggleToolLock={toggleToolLock}
          defaultStyle={defaultStyle}
          onChangeStyle={handleStyleChange}
        />

        {/* Main Canvas Workspace - expands to fill space */}
        <div className="flex-1 h-full z-10 relative">
          {/* Dynamic Background Mesh Effect inside canvas workspace */}
          <div className="absolute inset-0 pointer-events-none opacity-5 dark:opacity-[0.025] bg-[radial-gradient(#000_1.5px,transparent_1.5px)] dark:bg-[radial-gradient(#fff_1.5px,transparent_1.5px)] [background-size:24px_24px] z-0" />
          
          <CanvasContainer
            elements={elements}
            setElements={setElements}
            activeTool={activeTool}
            setActiveTool={setActiveTool}
            selectedElementId={selectedElementId}
            setSelectedElementId={setSelectedElementId}
            canvasState={canvasState}
            setCanvasState={setCanvasState}
            defaultStyle={defaultStyle}
            onRegisterAction={registerAction}
            onCursorMove={setCursorPos}
            lockedTools={lockedTools}
          />
        </div>

        {/* Style & Alignment Sidebar (Contextual controller - sits static on large screens lg:flex, floats on smaller screens) */}
        <PropertiesPanel
          activeTool={activeTool}
          selectedElement={selectedElement}
          style={defaultStyle}
          onChangeStyle={handleStyleChange}
          onDeleteSelected={handleDeleteSelected}
          onOrderElement={handleOrderElement}
          onToggleLock={handleToggleLock}
        />
      </div>

      {/* Bottom info panel (Zoom, Snap, stats, coordinates - horizontal footer) */}
      <BottomBar
        canvasState={canvasState}
        setCanvasState={setCanvasState}
        elementsCount={elements.length}
        cursorPos={cursorPos}
      />

      {/* Keyboard Shortcuts Dialog Overlay */}
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} />
    </div>
  );
}
