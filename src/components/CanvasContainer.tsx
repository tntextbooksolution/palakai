import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  Point,
  ToolType,
  WhiteboardElement,
  CanvasState,
  ElementStyle,
} from '../types';
import {
  screenToCanvas,
  canvasToScreen,
  getElementCenter,
  isPointHittingElement,
  rotatePoint,
  snap,
  drawArrowHead,
  getResizeCursor,
} from '../utils/geometry';

interface CanvasContainerProps {
  elements: WhiteboardElement[];
  setElements: React.Dispatch<React.SetStateAction<WhiteboardElement[]>>;
  activeTool: ToolType;
  setActiveTool: (tool: ToolType) => void;
  selectedElementId: string | null;
  setSelectedElementId: (id: string | null) => void;
  canvasState: CanvasState;
  setCanvasState: React.Dispatch<React.SetStateAction<CanvasState>>;
  defaultStyle: ElementStyle;
  onRegisterAction: (before: WhiteboardElement[], after: WhiteboardElement[]) => void;
  onCursorMove: (pos: { x: number; y: number } | null) => void;
  lockedTools: string[];
}

interface LaserPath {
  points: Point[];
  timestamps: number[];
}

export default function CanvasContainer({
  elements,
  setElements,
  activeTool,
  setActiveTool,
  selectedElementId,
  setSelectedElementId,
  canvasState,
  setCanvasState,
  defaultStyle,
  onRegisterAction,
  onCursorMove,
  lockedTools,
}: CanvasContainerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Editing state for Text and Sticky notes
  const [editingElementId, setEditingElementId] = useState<string | null>(null);
  const [editText, setEditText] = useState('');
  const editingTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Interaction State Machine
  const [interactionState, setInteractionState] = useState<
    'idle' | 'drawing' | 'shaping' | 'moving' | 'resizing' | 'rotating' | 'panning' | 'erasing'
  >('idle');

  // Multi-touch tracking
  const touchPointsRef = useRef<{ id: number; x: number; y: number }[]>([]);
  const lastTouchDistanceRef = useRef<number | null>(null);

  // Selection state
  const selectedElement = useMemo(() => {
    return elements.find((el) => el.id === selectedElementId) || null;
  }, [elements, selectedElementId]);

  // Points path being drawn currently (for pen/pencil/highlighter)
  const [currentPathPoints, setCurrentPathPoints] = useState<Point[]>([]);

  // Temp elements being dragged (shapes)
  const [tempShape, setTempShape] = useState<{
    startX: number;
    startY: number;
    currentX: number;
    currentY: number;
  } | null>(null);

  // Offset variables for drag tracking
  const dragStartCanvasPosRef = useRef<Point>({ x: 0, y: 0 });
  const elementStartStatesRef = useRef<WhiteboardElement[]>([]); // snapshot before action
  const resizeHandleRef = useRef<'tl' | 'tr' | 'bl' | 'br' | 'ml' | 'mr' | 'mt' | 'mb' | null>(null);

  // Laser Pointer State
  const [laserPaths, setLaserPaths] = useState<LaserPath[]>([]);

  // Grid background drawing logic
  const drawGrid = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    zoom: number,
    offsetX: number,
    offsetY: number,
    theme: 'light' | 'dark',
    gridType: 'dots' | 'lines',
    gridSize: number
  ) => {
    ctx.save();
    ctx.strokeStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(0, 0, 0, 0.035)';
    ctx.fillStyle = theme === 'dark' ? 'rgba(255, 255, 255, 0.08)' : 'rgba(0, 0, 0, 0.07)';

    const scaledGrid = gridSize * zoom;
    const startX = offsetX % scaledGrid;
    const startY = offsetY % scaledGrid;

    if (gridType === 'lines') {
      ctx.beginPath();
      // Vertical lines
      for (let x = startX; x < width; x += scaledGrid) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      // Horizontal lines
      for (let y = startY; y < height; y += scaledGrid) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();
    } else {
      // Dots Grid
      for (let x = startX; x < width; x += scaledGrid) {
        for (let y = startY; y < height; y += scaledGrid) {
          ctx.beginPath();
          ctx.arc(x, y, 1 * Math.max(0.5, zoom), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  };

  // Main Render loop to draw canvas elements
  const drawCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear and set sizing
    const width = canvas.width;
    const height = canvas.height;
    ctx.clearRect(0, 0, width, height);

    // Apply Background Color based on theme
    ctx.fillStyle = canvasState.theme === 'dark' ? '#121212' : '#f8fafc';
    ctx.fillRect(0, 0, width, height);

    const { zoom, offsetX, offsetY, gridEnabled, gridType, gridSize } = canvasState;

    // Draw Grid Pattern
    if (gridEnabled) {
      drawGrid(ctx, width, height, zoom, offsetX, offsetY, canvasState.theme, gridType, gridSize);
    }

    // Transformation context
    ctx.save();
    ctx.translate(offsetX, offsetY);
    ctx.scale(zoom, zoom);

    // Render Whiteboard Elements
    elements.forEach((el) => {
      // Don't draw the element currently under direct inline Text area editing
      if (el.id === editingElementId) return;

      ctx.save();
      ctx.globalAlpha = el.style.opacity;

      const center = getElementCenter(el);

      // Translate to element center for rotation, rotate, translate back
      ctx.translate(center.x, center.y);
      ctx.rotate(el.rotation);
      ctx.translate(-center.x, -center.y);

      // Config style parameters
      ctx.strokeStyle = el.style.strokeColor;
      ctx.lineWidth = el.style.strokeWidth;
      ctx.fillStyle = el.style.fillColor;

      // Apply line style
      if (el.style.strokeStyle === 'dashed') {
        ctx.setLineDash([el.style.strokeWidth * 3, el.style.strokeWidth * 3]);
      } else if (el.style.strokeStyle === 'dotted') {
        ctx.setLineDash([el.style.strokeWidth, el.style.strokeWidth * 2]);
      } else {
        ctx.setLineDash([]);
      }

      // Draw depending on Type
      switch (el.type) {
        case 'rectangle': {
          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') {
              ctx.globalAlpha = el.style.opacity * 0.3;
            }
            ctx.fillRect(el.x, el.y, el.width, el.height);
            ctx.restore();
          }
          ctx.strokeRect(el.x, el.y, el.width, el.height);
          break;
        }

        case 'circle': {
          ctx.beginPath();
          ctx.ellipse(
            center.x,
            center.y,
            Math.abs(el.width / 2),
            Math.abs(el.height / 2),
            0,
            0,
            Math.PI * 2
          );
          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') {
              ctx.globalAlpha = el.style.opacity * 0.3;
            }
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }

        case 'diamond': {
          ctx.beginPath();
          ctx.moveTo(center.x, el.y); // top
          ctx.lineTo(el.x + el.width, center.y); // right
          ctx.lineTo(center.x, el.y + el.height); // bottom
          ctx.lineTo(el.x, center.y); // left
          ctx.closePath();

          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') {
              ctx.globalAlpha = el.style.opacity * 0.3;
            }
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }

        case 'triangle': {
          ctx.beginPath();
          ctx.moveTo(center.x, el.y); // top apex
          ctx.lineTo(el.x, el.y + el.height); // bottom-left
          ctx.lineTo(el.x + el.width, el.y + el.height); // bottom-right
          ctx.closePath();

          if (el.style.fillStyle !== 'none') {
            ctx.save();
            if (el.style.fillStyle === 'semi') {
              ctx.globalAlpha = el.style.opacity * 0.3;
            }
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

          // Arrow head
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
          // Rounded sticky note card
          const stickyColor = el.style.stickyColor || '#fef08a';
          ctx.fillStyle = stickyColor;

          // Draw custom sticky note background with a subtle drop shadow
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.1)';
          ctx.shadowBlur = 8;
          ctx.shadowOffsetY = 4;
          ctx.beginPath();
          const r = 8; // rounded corner radius
          ctx.roundRect(el.x, el.y, el.width, el.height, r);
          ctx.fill();
          ctx.restore();

          // Sticky note border
          ctx.strokeStyle = 'rgba(0, 0, 0, 0.05)';
          ctx.lineWidth = 1;
          ctx.stroke();

          // Draw Text inside Sticky Note
          if (el.text) {
            ctx.fillStyle = '#171717'; // Sticky text color is always dark grey for contrast
            ctx.font = `500 ${el.style.fontSize}px Inter, sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';

            // Split into lines for basic wrapping
            const words = el.text.split(' ');
            const lines: string[] = [];
            let currentLine = '';
            const maxWidth = el.width - 20;

            words.forEach((word) => {
              const testLine = currentLine ? currentLine + ' ' + word : word;
              const metrics = ctx.measureText(testLine);
              if (metrics.width > maxWidth && currentLine) {
                lines.push(currentLine);
                currentLine = word;
              } else {
                currentLine = testLine;
              }
            });
            if (currentLine) lines.push(currentLine);

            const lineHeight = el.style.fontSize * 1.25;
            const totalTextHeight = lines.length * lineHeight;
            const startY = center.y - totalTextHeight / 2 + lineHeight / 2;

            lines.forEach((line, index) => {
              ctx.fillText(line, center.x, startY + index * lineHeight);
            });
          }
          break;
        }

        case 'text': {
          if (el.text) {
            ctx.fillStyle = el.style.strokeColor;
            const fontName =
              el.style.fontFamily === 'serif'
                ? 'Georgia, serif'
                : el.style.fontFamily === 'mono'
                ? 'JetBrains Mono, monospace'
                : 'Inter, sans-serif';
            ctx.font = `${el.style.fontSize}px ${fontName}`;
            ctx.textBaseline = 'top';

            const lines = el.text.split('\n');
            const lineHeight = el.style.fontSize * 1.3;
            lines.forEach((line, index) => {
              ctx.fillText(line, el.x, el.y + index * lineHeight);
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

            // Draw smooth curve using quadratic curve points
            for (let i = 1; i < el.points.length - 1; i++) {
              const xc = (el.points[i].x + el.points[i + 1].x) / 2;
              const yc = (el.points[i].y + el.points[i + 1].y) / 2;
              ctx.quadraticCurveTo(el.points[i].x, el.points[i].y, xc, yc);
            }

            // Fallback for last points
            if (el.points.length > 1) {
              const last = el.points[el.points.length - 1];
              ctx.lineTo(last.x, last.y);
            }

            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            if (el.type === 'highlighter') {
              ctx.save();
              ctx.globalCompositeOperation = 'multiply';
              ctx.strokeStyle = el.style.strokeColor;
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

    // Draw active drawing freehand paths (during active mouse interaction)
    if (currentPathPoints.length > 0 && ['pen', 'pencil', 'highlighter'].includes(activeTool)) {
      ctx.save();
      ctx.strokeStyle = defaultStyle.strokeColor;
      ctx.lineWidth = defaultStyle.strokeWidth;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (defaultStyle.strokeStyle === 'dashed') {
        ctx.setLineDash([defaultStyle.strokeWidth * 3, defaultStyle.strokeWidth * 3]);
      } else if (defaultStyle.strokeStyle === 'dotted') {
        ctx.setLineDash([defaultStyle.strokeWidth, defaultStyle.strokeWidth * 2]);
      }

      ctx.beginPath();
      ctx.moveTo(currentPathPoints[0].x, currentPathPoints[0].y);
      for (let i = 1; i < currentPathPoints.length - 1; i++) {
        const xc = (currentPathPoints[i].x + currentPathPoints[i + 1].x) / 2;
        const yc = (currentPathPoints[i].y + currentPathPoints[i + 1].y) / 2;
        ctx.quadraticCurveTo(currentPathPoints[i].x, currentPathPoints[i].y, xc, yc);
      }
      if (currentPathPoints.length > 1) {
        ctx.lineTo(currentPathPoints[currentPathPoints.length - 1].x, currentPathPoints[currentPathPoints.length - 1].y);
      }

      if (activeTool === 'highlighter') {
        ctx.save();
        ctx.globalCompositeOperation = 'multiply';
        ctx.globalAlpha = 0.4;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw active temporary shaping bounds (drag-to-create preview)
    if (tempShape && ['rectangle', 'circle', 'triangle', 'diamond', 'line', 'arrow'].includes(activeTool)) {
      ctx.save();
      ctx.strokeStyle = defaultStyle.strokeColor;
      ctx.lineWidth = defaultStyle.strokeWidth;
      ctx.fillStyle = defaultStyle.fillColor;
      ctx.globalAlpha = defaultStyle.opacity;

      if (defaultStyle.strokeStyle === 'dashed') {
        ctx.setLineDash([defaultStyle.strokeWidth * 3, defaultStyle.strokeWidth * 3]);
      } else if (defaultStyle.strokeStyle === 'dotted') {
        ctx.setLineDash([defaultStyle.strokeWidth, defaultStyle.strokeWidth * 2]);
      }

      const x = Math.min(tempShape.startX, tempShape.currentX);
      const y = Math.min(tempShape.startY, tempShape.currentY);
      const w = Math.abs(tempShape.startX - tempShape.currentX);
      const h = Math.abs(tempShape.startY - tempShape.currentY);
      const tcx = x + w / 2;
      const tcy = y + h / 2;

      switch (activeTool) {
        case 'rectangle': {
          if (defaultStyle.fillStyle !== 'none') {
            ctx.save();
            if (defaultStyle.fillStyle === 'semi') ctx.globalAlpha = defaultStyle.opacity * 0.3;
            ctx.fillRect(x, y, w, h);
            ctx.restore();
          }
          ctx.strokeRect(x, y, w, h);
          break;
        }
        case 'circle': {
          ctx.beginPath();
          ctx.ellipse(tcx, tcy, w / 2, h / 2, 0, 0, Math.PI * 2);
          if (defaultStyle.fillStyle !== 'none') {
            ctx.save();
            if (defaultStyle.fillStyle === 'semi') ctx.globalAlpha = defaultStyle.opacity * 0.3;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case 'diamond': {
          ctx.beginPath();
          ctx.moveTo(tcx, y);
          ctx.lineTo(x + w, tcy);
          ctx.lineTo(tcx, y + h);
          ctx.lineTo(x, tcy);
          ctx.closePath();
          if (defaultStyle.fillStyle !== 'none') {
            ctx.save();
            if (defaultStyle.fillStyle === 'semi') ctx.globalAlpha = defaultStyle.opacity * 0.3;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case 'triangle': {
          ctx.beginPath();
          ctx.moveTo(tcx, y);
          ctx.lineTo(x, y + h);
          ctx.lineTo(x + w, y + h);
          ctx.closePath();
          if (defaultStyle.fillStyle !== 'none') {
            ctx.save();
            if (defaultStyle.fillStyle === 'semi') ctx.globalAlpha = defaultStyle.opacity * 0.3;
            ctx.fill();
            ctx.restore();
          }
          ctx.stroke();
          break;
        }
        case 'line':
        case 'arrow': {
          ctx.beginPath();
          ctx.moveTo(tempShape.startX, tempShape.startY);
          ctx.lineTo(tempShape.currentX, tempShape.currentY);
          ctx.stroke();

          if (activeTool === 'arrow') {
            ctx.save();
            ctx.fillStyle = defaultStyle.strokeColor;
            drawArrowHead(
              ctx,
              { x: tempShape.startX, y: tempShape.startY },
              { x: tempShape.currentX, y: tempShape.currentY },
              defaultStyle.strokeWidth * 3 + 6
            );
            ctx.restore();
          }
          break;
        }
      }
      ctx.restore();
    }

    // Draw Laser Trails (glow + fade over 1000ms)
    laserPaths.forEach((path) => {
      if (path.points.length < 2) return;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Laser Pointer style (bright glowing red core)
      ctx.strokeStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 12;

      ctx.beginPath();
      ctx.moveTo(path.points[0].x, path.points[0].y);
      for (let i = 1; i < path.points.length; i++) {
        // Compute fading opacity based on point age
        const age = Date.now() - path.timestamps[i];
        const opacity = Math.max(0, 1 - age / 1200);

        ctx.strokeStyle = `rgba(239, 68, 68, ${opacity})`;
        ctx.lineWidth = 4 * opacity;
        ctx.lineTo(path.points[i].x, path.points[i].y);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(path.points[i].x, path.points[i].y);
      }
      ctx.restore();
    });

    // Draw SELECTION BORDERS AND CONTROL HANDLES (If Select tool & element is selected)
    if (activeTool === 'select' && selectedElement) {
      const el = selectedElement;
      const center = getElementCenter(el);

      ctx.save();
      ctx.translate(center.x, center.y);
      ctx.rotate(el.rotation);
      ctx.translate(-center.x, -center.y);

      // Selection bounding box border
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 1.5 / zoom;
      ctx.setLineDash([4 / zoom, 4 / zoom]);
      ctx.strokeRect(el.x, el.y, el.width, el.height);

      if (!el.isLocked) {
        // Draw 8 Resizing handles
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 2 / zoom;

        const size = 8 / zoom; // Handle scale with zoom
        const half = size / 2;

        const handles = {
          tl: { x: el.x, y: el.y },
          tr: { x: el.x + el.width, y: el.y },
          bl: { x: el.x, y: el.y + el.height },
          br: { x: el.x + el.width, y: el.y + el.height },
          ml: { x: el.x, y: el.y + el.height / 2 },
          mr: { x: el.x + el.width, y: el.y + el.height / 2 },
          mt: { x: el.x + el.width / 2, y: el.y },
          mb: { x: el.x + el.width / 2, y: el.y + el.height },
        };

        Object.entries(handles).forEach(([h, pt]) => {
          ctx.beginPath();
          ctx.fillRect(pt.x - half, pt.y - half, size, size);
          ctx.strokeRect(pt.x - half, pt.y - half, size, size);
        });

        // Rotation Handle (hanging pin above mt handle)
        const rotLineLen = 24 / zoom;
        const rotPtY = el.y - rotLineLen;
        const rotPtX = el.x + el.width / 2;

        ctx.beginPath();
        ctx.moveTo(rotPtX, el.y);
        ctx.lineTo(rotPtX, rotPtY);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(rotPtX, rotPtY, 5 / zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        // Render padlock if locked and selected
        ctx.fillStyle = '#f59e0b';
        ctx.font = `${12 / zoom}px sans-serif`;
        ctx.fillText('🔒 Locked', el.x, el.y - 8 / zoom);
      }

      ctx.restore();
    }

    ctx.restore();
  };

  // Setup Resize Observer for window resizing
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) return;

      canvas.width = container.clientWidth;
      canvas.height = container.clientHeight;
      drawCanvas();
    };

    window.addEventListener('resize', handleResize);
    // Initial size setting
    handleResize();

    return () => window.removeEventListener('resize', handleResize);
  }, [elements, canvasState, selectedElementId, currentPathPoints, tempShape, laserPaths, editingElementId]);

  // Redraw whenever relevant elements change
  useEffect(() => {
    drawCanvas();
  }, [elements, canvasState, selectedElementId, currentPathPoints, tempShape, laserPaths, editingElementId]);

  // Background laser decay loop
  useEffect(() => {
    let animationId: number;

    const decayLasers = () => {
      setLaserPaths((prevPaths) => {
        const now = Date.now();
        const updated = prevPaths
          .map((path) => {
            const freshIdx = path.timestamps.findIndex((t) => now - t < 1200);
            if (freshIdx === -1) return null;
            return {
              points: path.points.slice(freshIdx),
              timestamps: path.timestamps.slice(freshIdx),
            };
          })
          .filter((p): p is LaserPath => p !== null && p.points.length > 0);

        return updated;
      });

      animationId = requestAnimationFrame(decayLasers);
    };

    animationId = requestAnimationFrame(decayLasers);
    return () => cancelAnimationFrame(animationId);
  }, []);

  // Sync edit field value if selection is updated
  useEffect(() => {
    if (editingElementId) {
      const editingEl = elements.find((el) => el.id === editingElementId);
      if (editingEl) {
        setEditText(editingEl.text || '');
        setTimeout(() => {
          if (editingTextareaRef.current) {
            editingTextareaRef.current.focus();
            editingTextareaRef.current.select();
          }
        }, 50);
      }
    }
  }, [editingElementId]);

  // Core event delegates mapping screens to canvas coordinates
  const getCanvasCoordsFromEvent = (e: React.MouseEvent | React.TouchEvent): Point => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };

    const rect = canvas.getBoundingClientRect();
    let screenX = 0;
    let screenY = 0;

    if ('touches' in e) {
      if (e.touches.length > 0) {
        screenX = e.touches[0].clientX - rect.left;
        screenY = e.touches[0].clientY - rect.top;
      } else if (e.changedTouches.length > 0) {
        screenX = e.changedTouches[0].clientX - rect.left;
        screenY = e.changedTouches[0].clientY - rect.top;
      }
    } else {
      screenX = e.clientX - rect.left;
      screenY = e.clientY - rect.top;
    }

    return screenToCanvas(
      screenX,
      screenY,
      canvasState.zoom,
      canvasState.offsetX,
      canvasState.offsetY
    );
  };

  const handlePointerDown = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    // Left clicks only for mouse (middle clicks are for pan)
    if ('button' in e && e.button !== 0 && e.button !== 1) return;

    // Prevent default on mouse to stop selection flickering, keep text inputs focusable
    if (!('touches' in e) && editingElementId) return;

    const canvasPt = getCanvasCoordsFromEvent(e);
    dragStartCanvasPosRef.current = canvasPt;

    // Pinch-to-zoom capture for mobile
    if ('touches' in e && e.touches.length === 2) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      lastTouchDistanceRef.current = dist;
      setInteractionState('panning');
      return;
    }

    // 1. Pan Action Check (Space bar pan or Hand tool selected or middle mouse button clicked)
    const isPanMode = activeTool === 'pan' || ( 'button' in e && e.button === 1);
    if (isPanMode) {
      setInteractionState('panning');
      return;
    }

    // 2. Laser Pointer
    if (activeTool === 'laser') {
      setInteractionState('drawing');
      setLaserPaths((prev) => [...prev, { points: [canvasPt], timestamps: [Date.now()] }]);
      return;
    }

    // 3. Eraser Pointer (Element deletion)
    if (activeTool === 'eraser') {
      setInteractionState('erasing');
      eraseElementsAtPoint(canvasPt);
      return;
    }

    // 4. Freehand Paths (Pen, Pencil, Highlighter)
    if (['pen', 'pencil', 'highlighter'].includes(activeTool)) {
      setInteractionState('drawing');
      setCurrentPathPoints([canvasPt]);
      return;
    }

    // 5. Drag to create shapes
    if (['rectangle', 'circle', 'triangle', 'diamond', 'line', 'arrow'].includes(activeTool)) {
      setInteractionState('shaping');
      const roundedX = snap(canvasPt.x, canvasState.gridSize, canvasState.snapToGrid);
      const roundedY = snap(canvasPt.y, canvasState.gridSize, canvasState.snapToGrid);
      setTempShape({
        startX: roundedX,
        startY: roundedY,
        currentX: roundedX,
        currentY: roundedY,
      });
      return;
    }

    // 6. Text tool clicked - instant placement
    if (activeTool === 'text' || activeTool === 'sticky') {
      const roundedX = snap(canvasPt.x, canvasState.gridSize, canvasState.snapToGrid);
      const roundedY = snap(canvasPt.y, canvasState.gridSize, canvasState.snapToGrid);

      const newElId = 'el_' + Date.now() + Math.random().toString(36).substring(2, 6);
      const isSticky = activeTool === 'sticky';

      const newEl: WhiteboardElement = {
        id: newElId,
        type: activeTool,
        x: roundedX,
        y: roundedY,
        width: isSticky ? 160 : 180,
        height: isSticky ? 160 : 40,
        rotation: 0,
        text: isSticky ? 'New note' : 'Click to edit text',
        style: {
          ...defaultStyle,
          // Assign random preset sticky note color for flavor
          stickyColor: isSticky ? defaultStyle.stickyColor || '#fef08a' : undefined,
          fillColor: isSticky ? defaultStyle.stickyColor || '#fef08a' : 'none',
        },
      };

      setElements((prev) => [...prev, newEl]);
      onRegisterAction(elements, [...elements, newEl]);
      setSelectedElementId(newElId);
      setEditingElementId(newElId);
      if (!lockedTools.includes(activeTool)) {
        setActiveTool('select');
      }
      return;
    }

    // 7. Selection Actions (Handles, rotate or drag-move)
    if (activeTool === 'select') {
      // Check if clicking inside handles of selected element first!
      if (selectedElement && !selectedElement.isLocked) {
        const handleHit = checkHandleHit(canvasPt, selectedElement);
        if (handleHit) {
          resizeHandleRef.current = handleHit.handle;
          if (handleHit.handle === 'rot') {
            setInteractionState('rotating');
          } else {
            setInteractionState('resizing');
          }
          elementStartStatesRef.current = JSON.parse(JSON.stringify(elements)); // snapshot elements
          return;
        }
      }

      // Check if clicking on elements (starting from top-most z-index in reverse)
      let clickedElement: WhiteboardElement | null = null;
      for (let i = elements.length - 1; i >= 0; i--) {
        const el = elements[i];
        if (isPointHittingElement(canvasPt, el, 8 / canvasState.zoom)) {
          clickedElement = el;
          break;
        }
      }

      if (clickedElement) {
        setSelectedElementId(clickedElement.id);
        setInteractionState('moving');
        elementStartStatesRef.current = JSON.parse(JSON.stringify(elements)); // snapshot
      } else {
        setSelectedElementId(null);
        setInteractionState('idle');
      }
    }
  };

  const handlePointerMove = (e: React.MouseEvent<HTMLDivElement> | React.TouchEvent<HTMLDivElement>) => {
    const canvasPt = getCanvasCoordsFromEvent(e);
    onCursorMove(canvasPt);

    // 1. Double touch pinch-to-zoom
    if ('touches' in e && e.touches.length === 2 && lastTouchDistanceRef.current !== null) {
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const dist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
      const factor = dist / lastTouchDistanceRef.current;
      lastTouchDistanceRef.current = dist;

      setCanvasState((prev) => {
        const nextZoom = Math.min(5.0, Math.max(0.1, parseFloat((prev.zoom * (factor > 1 ? 1.05 : 0.95)).toFixed(2))));
        return { ...prev, zoom: nextZoom };
      });
      return;
    }

    if (interactionState === 'idle') return;

    // 2. Pan Canvas
    if (interactionState === 'panning') {
      const deltaX = ('touches' in e) ? 0 : e.movementX;
      const deltaY = ('touches' in e) ? 0 : e.movementY;

      if ('touches' in e) {
        // Simple touch panning
        const touch = e.touches[0];
        const canvas = canvasRef.current;
        if (canvas) {
          const rect = canvas.getBoundingClientRect();
          const screenX = touch.clientX - rect.left;
          const screenY = touch.clientY - rect.top;

          const lastPt = screenToCanvas(
            screenX,
            screenY,
            canvasState.zoom,
            canvasState.offsetX,
            canvasState.offsetY
          );
          setCanvasState((prev) => ({
            ...prev,
            offsetX: prev.offsetX + (lastPt.x - dragStartCanvasPosRef.current.x) * prev.zoom,
            offsetY: prev.offsetY + (lastPt.y - dragStartCanvasPosRef.current.y) * prev.zoom,
          }));
        }
      } else {
        setCanvasState((prev) => ({
          ...prev,
          offsetX: prev.offsetX + deltaX,
          offsetY: prev.offsetY + deltaY,
        }));
      }
      return;
    }

    // 3. Drawing Laser Pointer Trail
    if (activeTool === 'laser' && interactionState === 'drawing') {
      setLaserPaths((prev) => {
        const copy = [...prev];
        const currentPath = copy[copy.length - 1];
        if (currentPath) {
          currentPath.points.push(canvasPt);
          currentPath.timestamps.push(Date.now());
        }
        return copy;
      });
      return;
    }

    // 4. Eraser dragging
    if (activeTool === 'eraser' && interactionState === 'erasing') {
      eraseElementsAtPoint(canvasPt);
      return;
    }

    // 5. Pen, Pencil, Highlighter
    if (interactionState === 'drawing' && currentPathPoints.length > 0) {
      setCurrentPathPoints((prev) => [...prev, canvasPt]);
      return;
    }

    // 6. Shape drag drawing
    if (interactionState === 'shaping' && tempShape) {
      const roundedX = snap(canvasPt.x, canvasState.gridSize, canvasState.snapToGrid);
      const roundedY = snap(canvasPt.y, canvasState.gridSize, canvasState.snapToGrid);
      setTempShape((prev) => prev ? { ...prev, currentX: roundedX, currentY: roundedY } : null);
      return;
    }

    // 7. Selection Moving
    if (interactionState === 'moving' && selectedElement) {
      if (selectedElement.isLocked) return;

      const deltaX = canvasPt.x - dragStartCanvasPosRef.current.x;
      const deltaY = canvasPt.y - dragStartCanvasPosRef.current.y;

      setElements((prev) =>
        prev.map((el) => {
          if (el.id === selectedElement.id) {
            const snapX = snap(el.x + deltaX, canvasState.gridSize, canvasState.snapToGrid);
            const snapY = snap(el.y + deltaY, canvasState.gridSize, canvasState.snapToGrid);
            return {
              ...el,
              x: snapX,
              y: snapY,
            };
          }
          return el;
        })
      );
      // Reset drag start anchor to current pos for relative offset tracking
      dragStartCanvasPosRef.current = canvasPt;
      return;
    }

    // 8. Selection Resizing
    if (interactionState === 'resizing' && selectedElement && resizeHandleRef.current) {
      const el = selectedElement;
      if (el.isLocked) return;

      const handle = resizeHandleRef.current;
      const center = getElementCenter(el);

      // Rotate drag mouse delta to local coordinate axis of the shape
      const rotatedPt = rotatePoint(canvasPt, center, -el.rotation);
      const rotatedStartPt = rotatePoint(dragStartCanvasPosRef.current, center, -el.rotation);

      const dx = rotatedPt.x - rotatedStartPt.x;
      const dy = rotatedPt.y - rotatedStartPt.y;

      setElements((prev) =>
        prev.map((item) => {
          if (item.id === el.id) {
            let nextX = item.x;
            let nextY = item.y;
            let nextW = item.width;
            let nextH = item.height;

            // Simple resizing updates depending on which handle is held
            if (handle.includes('r')) nextW += dx;
            if (handle.includes('l')) {
              nextX += dx;
              nextW -= dx;
            }
            if (handle.includes('b')) nextH += dy;
            if (handle.includes('t')) {
              nextY += dy;
              nextH -= dy;
            }

            // Snap resize to grid
            if (canvasState.snapToGrid) {
              nextX = snap(nextX, canvasState.gridSize, true);
              nextY = snap(nextY, canvasState.gridSize, true);
              nextW = snap(nextW, canvasState.gridSize, true);
              nextH = snap(nextH, canvasState.gridSize, true);
            }

            // Enforce minimum bounding box dimensions
            if (nextW < 10) nextW = 10;
            if (nextH < 10) nextH = 10;

            return {
              ...item,
              x: nextX,
              y: nextY,
              width: nextW,
              height: nextH,
            };
          }
          return item;
        })
      );

      dragStartCanvasPosRef.current = canvasPt;
      return;
    }

    // 9. Bounding box Rotating
    if (interactionState === 'rotating' && selectedElement) {
      const el = selectedElement;
      if (el.isLocked) return;

      const center = getElementCenter(el);
      // Calculate angle from element center to the active cursor point
      const angle = Math.atan2(canvasPt.y - center.y, canvasPt.x - center.x);

      // Subtract PI / 2 because rotation handle vector is 90 deg offset from center
      const finalAngle = angle + Math.PI / 2;

      setElements((prev) =>
        prev.map((item) => {
          if (item.id === el.id) {
            return {
              ...item,
              rotation: finalAngle,
            };
          }
          return item;
        })
      );
    }
  };

  const handlePointerUp = () => {
    lastTouchDistanceRef.current = null;

    if (interactionState === 'idle') return;

    // Reset interaction state to idle
    setInteractionState('idle');

    // Action commits for history stacks
    // 1. Drawing path completion (pen, pencil, highlighter)
    if (['pen', 'pencil', 'highlighter'].includes(activeTool) && currentPathPoints.length > 1) {
      const newPathId = 'el_' + Date.now() + Math.random().toString(36).substring(2, 6);

      // Compute bounding box containing path for selector outline
      let minX = Infinity;
      let maxX = -Infinity;
      let minY = Infinity;
      let maxY = -Infinity;

      currentPathPoints.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      });

      const newPath: WhiteboardElement = {
        id: newPathId,
        type: activeTool,
        x: minX,
        y: minY,
        width: maxX - minX,
        height: maxY - minY,
        rotation: 0,
        points: currentPathPoints,
        style: { ...defaultStyle },
      };

      setElements((prev) => [...prev, newPath]);
      onRegisterAction(elements, [...elements, newPath]);
      setCurrentPathPoints([]);
    }

    // 2. Drag shape creation completion
    if (tempShape) {
      const id = 'el_' + Date.now() + Math.random().toString(36).substring(2, 6);
      const x = Math.min(tempShape.startX, tempShape.currentX);
      const y = Math.min(tempShape.startY, tempShape.currentY);
      const w = Math.abs(tempShape.startX - tempShape.currentX);
      const h = Math.abs(tempShape.startY - tempShape.currentY);

      if (w > 2 || h > 2) {
        const newShape: WhiteboardElement = {
          id,
          type: activeTool,
          x: activeTool === 'line' || activeTool === 'arrow' ? tempShape.startX : x,
          y: activeTool === 'line' || activeTool === 'arrow' ? tempShape.startY : y,
          width: activeTool === 'line' || activeTool === 'arrow' ? tempShape.currentX - tempShape.startX : w,
          height: activeTool === 'line' || activeTool === 'arrow' ? tempShape.currentY - tempShape.startY : h,
          rotation: 0,
          style: { ...defaultStyle },
        };

        setElements((prev) => [...prev, newShape]);
        onRegisterAction(elements, [...elements, newShape]);
        setSelectedElementId(id);
        if (!lockedTools.includes(activeTool)) {
          setActiveTool('select');
        }
      }
      setTempShape(null);
    }

    // 3. Move/Resize/Rotate Actions Commit
    if (
      (interactionState === 'moving' ||
        interactionState === 'resizing' ||
        interactionState === 'rotating') &&
      selectedElement
    ) {
      // Compare elements before and after
      onRegisterAction(elementStartStatesRef.current, elements);
    }

    resizeHandleRef.current = null;
  };

  const handlePointerLeave = () => {
    handlePointerUp();
    onCursorMove(null);
  };

  // Eraser helper: Checks point intersection with shapes and deletes them
  const eraseElementsAtPoint = (point: Point) => {
    let deletedSome = false;
    const nextElements = elements.filter((el) => {
      const hit = isPointHittingElement(point, el, 12 / canvasState.zoom);
      if (hit) {
        deletedSome = true;
        return false;
      }
      return true;
    });

    if (deletedSome) {
      setElements(nextElements);
      onRegisterAction(elements, nextElements);
      if (selectedElementId && !nextElements.some((el) => el.id === selectedElementId)) {
        setSelectedElementId(null);
      }
    }
  };

  // Selection Hit detection for handles (TL, TR, BL, BR, ML, MR, MT, MB, Rotation handle)
  const checkHandleHit = (
    pt: Point,
    el: WhiteboardElement
  ): { handle: 'tl' | 'tr' | 'bl' | 'br' | 'ml' | 'mr' | 'mt' | 'mb' | 'rot' } | null => {
    const center = getElementCenter(el);
    const localPt = rotatePoint(pt, center, -el.rotation);

    const hitThreshold = 10 / canvasState.zoom;

    // Handles map in local coordinates
    const left = el.x;
    const right = el.x + el.width;
    const top = el.y;
    const bottom = el.y + el.height;
    const mx = el.x + el.width / 2;
    const my = el.y + el.height / 2;

    const rotPtY = el.y - 24 / canvasState.zoom;

    // Check rotation handle first (highest precision)
    if (Math.hypot(localPt.x - mx, localPt.y - rotPtY) <= hitThreshold + 2) {
      return { handle: 'rot' };
    }

    const handles = {
      tl: { x: left, y: top },
      tr: { x: right, y: top },
      bl: { x: left, y: bottom },
      br: { x: right, y: bottom },
      ml: { x: left, y: my },
      mr: { x: right, y: my },
      mt: { x: mx, y: top },
      mb: { x: mx, y: bottom },
    } as const;

    for (const [name, hpt] of Object.entries(handles)) {
      if (Math.hypot(localPt.x - hpt.x, localPt.y - hpt.y) <= hitThreshold) {
        return { handle: name as any };
      }
    }

    return null;
  };

  // Handle double clicking element to trigger inline text area edit
  const handleDoubleClick = (e: React.MouseEvent) => {
    if (activeTool !== 'select') return;

    const canvasPt = getCanvasCoordsFromEvent(e);

    // Look for top text/sticky element under mouse
    for (let i = elements.length - 1; i >= 0; i--) {
      const el = elements[i];
      if (
        (el.type === 'text' || el.type === 'sticky') &&
        isPointHittingElement(canvasPt, el, 8)
      ) {
        setEditingElementId(el.id);
        setEditText(el.text || '');
        break;
      }
    }
  };

  // Commit text editing overlay changes
  const handleCommitText = () => {
    if (!editingElementId) return;

    const originalEl = elements.find((el) => el.id === editingElementId);
    if (!originalEl) {
      setEditingElementId(null);
      return;
    }

    const trimmed = editText.trim();

    if (!trimmed) {
      // Delete empty elements
      const updated = elements.filter((el) => el.id !== editingElementId);
      setElements(updated);
      onRegisterAction(elements, updated);
      setSelectedElementId(null);
    } else {
      // Commit value
      const updated = elements.map((el) => {
        if (el.id === editingElementId) {
          // Adjust bounding box dynamically based on text layout lines (for Text element only, stickies have fixed bounds)
          let finalW = el.width;
          let finalH = el.height;

          if (el.type === 'text') {
            const canvas = canvasRef.current;
            if (canvas) {
              const ctx = canvas.getContext('2d');
              if (ctx) {
                ctx.save();
                ctx.font = `${el.style.fontSize}px Inter, sans-serif`;
                const lines = trimmed.split('\n');
                let maxW = 80;
                lines.forEach((l) => {
                  const m = ctx.measureText(l);
                  if (m.width > maxW) maxW = m.width;
                });
                finalW = maxW + 16;
                finalH = lines.length * (el.style.fontSize * 1.3) + 12;
                ctx.restore();
              }
            }
          }

          return {
            ...el,
            text: trimmed,
            width: finalW,
            height: finalH,
          };
        }
        return el;
      });

      setElements(updated);
      onRegisterAction(elements, updated);
    }

    setEditingElementId(null);
  };

  // Render cursor style dynamically based on selection state
  const getCursorStyle = (): string => {
    if (activeTool === 'pan' || interactionState === 'panning') {
      return interactionState === 'panning' ? 'cursor-grabbing' : 'cursor-grab';
    }
    if (activeTool === 'laser') return 'cursor-crosshair';
    if (activeTool === 'eraser') return 'cursor-cell';
    if (activeTool === 'text') return 'cursor-text';
    if (['pen', 'pencil', 'highlighter'].includes(activeTool)) return 'cursor-crosshair';

    // Bounding box cursors
    if (activeTool === 'select' && selectedElement) {
      if (interactionState === 'moving') return 'cursor-move';
      if (interactionState === 'rotating') return 'cursor-crosshair';
    }

    return 'cursor-default';
  };

  // Convert canvas element coordinates back to screen pixel placement for Text editing overlays
  const getEditingOverlayPosition = () => {
    if (!editingElementId) return null;
    const el = elements.find((el) => el.id === editingElementId);
    if (!el) return null;

    const screenPos = canvasToScreen(
      el.x,
      el.y,
      canvasState.zoom,
      canvasState.offsetX,
      canvasState.offsetY
    );

    // Apply rotation stylesheet directly to absolute overlay textarea!
    return {
      left: `${screenPos.x}px`,
      top: `${screenPos.y}px`,
      width: `${el.width * canvasState.zoom}px`,
      height: `${el.height * canvasState.zoom}px`,
      transform: `rotate(${el.rotation}rad)`,
      transformOrigin: 'top left',
      fontSize: `${el.style.fontSize * canvasState.zoom}px`,
    };
  };

  const overlayPos = getEditingOverlayPosition();
  const editingEl = elements.find((el) => el.id === editingElementId);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden select-none touch-none ${getCursorStyle()}`}
      onMouseDown={handlePointerDown}
      onMouseMove={handlePointerMove}
      onMouseUp={handlePointerUp}
      onMouseLeave={handlePointerLeave}
      onTouchStart={handlePointerDown}
      onTouchMove={handlePointerMove}
      onTouchEnd={handlePointerUp}
      onDoubleClick={handleDoubleClick}
    >
      <canvas ref={canvasRef} className="absolute inset-0 block" />

      {/* TEXT AREA ABSOLUTE INPUT OVERLAY */}
      {editingElementId && overlayPos && editingEl && (
        <div
          style={{
            position: 'absolute',
            left: overlayPos.left,
            top: overlayPos.top,
            width: overlayPos.width,
            height: overlayPos.height,
            transform: overlayPos.transform,
            transformOrigin: overlayPos.transformOrigin,
            zIndex: 100,
          }}
          className="flex items-stretch justify-stretch pointer-events-auto"
        >
          <textarea
            ref={editingTextareaRef}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            onBlur={handleCommitText}
            onKeyDown={(e) => {
              // Commit on Ctrl+Enter or Shift+Enter, or standard Enter for single-line sticky notes
              if (e.key === 'Enter' && (e.ctrlKey || editingEl.type === 'sticky')) {
                e.preventDefault();
                handleCommitText();
              }
            }}
            style={{
              fontSize: overlayPos.fontSize,
              fontFamily:
                editingEl.style.fontFamily === 'serif'
                  ? 'Georgia, serif'
                  : editingEl.style.fontFamily === 'mono'
                  ? 'JetBrains Mono, monospace'
                  : 'Inter, sans-serif',
              color: editingEl.type === 'sticky' ? '#171717' : editingEl.style.strokeColor,
              textAlign: editingEl.type === 'sticky' ? 'center' : 'left',
              padding: editingEl.type === 'sticky' ? '12px' : '4px',
              backgroundColor: editingEl.type === 'sticky' ? editingEl.style.stickyColor || '#fef08a' : 'transparent',
              borderColor: editingEl.type === 'sticky' ? 'rgba(0,0,0,0.1)' : '#3b82f6',
              boxShadow: editingEl.type === 'sticky' ? '0 10px 15px -3px rgba(0,0,0,0.1)' : '0 0 0 2px rgba(59,130,246,0.5)',
            }}
            className="w-full h-full resize-none border rounded-lg focus:outline-none leading-relaxed overflow-hidden font-medium"
          />
        </div>
      )}
    </div>
  );
}
