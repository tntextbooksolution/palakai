import getStroke from 'perfect-freehand';
import {
  BackgroundPattern,
  BoardObject,
  BoardPage,
  ThemeMode,
} from '../types/whiteboard';
import { getLineDashPattern, getObjectBounds } from './geometryEngine';
import { sampleFunction } from './mathParser';

// Image, SVG, Path2D & graph curve caches for silky-smooth 60 FPS canvas rendering
const imageCache = new Map<string, HTMLImageElement>();
const freehandPathCache = new WeakMap<
  NonNullable<BoardObject['points']>,
  { len: number; size: number; path: Path2D }
>();
const calligraphyPathCache = new WeakMap<
  NonNullable<BoardObject['points']>,
  { len: number; size: number; path: Path2D }
>();
const graphCurveCache = new Map<string, ReturnType<typeof sampleFunction>>();
const MAX_GRAPH_CACHE_ENTRIES = 64;

function getCachedGraphSegments(
  expression: string,
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  samples = 240
) {
  const key = `${expression}|${xMin}|${xMax}|${yMin}|${yMax}|${samples}`;
  const hit = graphCurveCache.get(key);
  if (hit) return hit;
  const segments = sampleFunction(expression, xMin, xMax, yMin, yMax, samples);
  if (graphCurveCache.size >= MAX_GRAPH_CACHE_ENTRIES) {
    const oldestKey = graphCurveCache.keys().next().value;
    if (oldestKey !== undefined) graphCurveCache.delete(oldestKey);
  }
  graphCurveCache.set(key, segments);
  return segments;
}

function getCachedFreehandPath(
  points: NonNullable<BoardObject['points']>,
  size: number
): Path2D {
  const cached = freehandPathCache.get(points);
  if (cached && cached.len === points.length && cached.size === size) {
    return cached.path;
  }
  const strokeInput = points.map(([x, y, p]) => (p !== undefined ? [x, y, p] : [x, y]));
  const stroke = getStroke(strokeInput, {
    size: size * 2.1,
    thinning: 0.55,
    smoothing: 0.55,
    streamline: 0.5,
    simulatePressure: points.every((p) => p[2] === undefined || p[2] === 0.5),
  });
  const path = getSvgPathFromStroke(stroke);
  freehandPathCache.set(points, { len: points.length, size, path });
  return path;
}

function getCachedCalligraphyPath(
  points: NonNullable<BoardObject['points']>,
  size: number
): Path2D {
  const cached = calligraphyPathCache.get(points);
  if (cached && cached.len === points.length && cached.size === size) {
    return cached.path;
  }
  const path = new Path2D();
  const nibW = Math.max(4, size * 2.6);
  const nibH = Math.max(1.5, size * 0.55);
  const nibAngle = -Math.PI / 4; // 45-degree calligraphy nib
  for (let i = 1; i < points.length; i++) {
    const [x0, y0, p0 = 0.5] = points[i - 1];
    const [x1, y1, p1 = 0.5] = points[i];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const steps = Math.max(1, Math.ceil(dist / 2));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      const pr = 0.65 + (p0 + (p1 - p0) * t) * 0.7;
      const rx = (nibW * pr) / 2;
      const ry = (nibH * pr) / 2;
      path.moveTo(px + rx * Math.cos(nibAngle), py + rx * Math.sin(nibAngle));
      path.ellipse(px, py, rx, ry, nibAngle, 0, Math.PI * 2);
    }
  }
  calligraphyPathCache.set(points, { len: points.length, size, path });
  return path;
}

export function getCachedImage(src: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(src);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.onload = () => {
    onLoad?.();
  };
  img.src = src;
  imageCache.set(src, img);
  return null;
}

export function getSvgDataUrl(svgMarkup: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
}

function getSvgPathFromStroke(stroke: number[][]): Path2D {
  const path = new Path2D();
  if (!stroke.length) return path;
  const [first, ...rest] = stroke;
  path.moveTo(first[0], first[1]);
  for (let i = 0; i < rest.length; i++) {
    const p0 = stroke[i];
    const p1 = rest[i];
    const midX = (p0[0] + p1[0]) / 2;
    const midY = (p0[1] + p1[1]) / 2;
    path.quadraticCurveTo(p0[0], p0[1], midX, midY);
  }
  path.closePath();
  return path;
}

export function drawPageBackground(
  ctx: CanvasRenderingContext2D,
  page: BoardPage,
  themeMode: ThemeMode,
  onAssetLoad?: () => void
) {
  const isChalk = page.background === 'chalkboard';
  const isDarkUi = themeMode === 'dark';

  ctx.save();
  // Page base fill
  if (isChalk) {
    ctx.fillStyle = '#162722';
  } else if (isDarkUi) {
    ctx.fillStyle = '#0f172a';
  } else {
    ctx.fillStyle = '#ffffff';
  }
  ctx.fillRect(0, 0, page.width, page.height);

  // Imported PDF or background image
  if (page.backgroundImage) {
    const bgImg = getCachedImage(page.backgroundImage, onAssetLoad);
    if (bgImg) {
      ctx.drawImage(bgImg, 0, 0, page.width, page.height);
    }
  }

  // Pattern overlay
  const pattern: BackgroundPattern = page.background;
  if (pattern === 'ruled') {
    ctx.strokeStyle = isDarkUi ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 40; y < page.height; y += 34) {
      ctx.moveTo(0, y);
      ctx.lineTo(page.width, y);
    }
    ctx.stroke();
    // Margin rule
    ctx.strokeStyle = isDarkUi ? 'rgba(248,113,113,0.22)' : 'rgba(239,68,68,0.22)';
    ctx.beginPath();
    ctx.moveTo(76, 0);
    ctx.lineTo(76, page.height);
    ctx.stroke();
  } else if (pattern === 'dot') {
    ctx.fillStyle = isDarkUi ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.32)';
    for (let x = 24; x < page.width; x += 28) {
      for (let y = 24; y < page.height; y += 28) {
        ctx.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  } else if (pattern === 'graph') {
    const step = 28;
    ctx.strokeStyle = isDarkUi ? 'rgba(148,163,184,0.1)' : 'rgba(148,163,184,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = 0; x <= page.width; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, page.height);
    }
    for (let y = 0; y <= page.height; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(page.width, y);
    }
    ctx.stroke();

    // Major gridlines every 5 squares
    ctx.strokeStyle = isDarkUi ? 'rgba(148,163,184,0.2)' : 'rgba(100,116,139,0.3)';
    ctx.beginPath();
    for (let x = 0; x <= page.width; x += step * 5) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, page.height);
    }
    for (let y = 0; y <= page.height; y += step * 5) {
      ctx.moveTo(0, y);
      ctx.lineTo(page.width, y);
    }
    ctx.stroke();
  }

  // Crop inset mask if user cropped page margins
  if (page.cropInsets) {
    const { top, right, bottom, left } = page.cropInsets;
    ctx.strokeStyle = 'rgba(37, 99, 235, 0.5)';
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(left, top, page.width - left - right, page.height - top - bottom);
    ctx.setLineDash([]);
  }

  // Page hairline border
  ctx.strokeStyle = isChalk
    ? 'rgba(255,255,255,0.12)'
    : isDarkUi
      ? 'rgba(148,163,184,0.22)'
      : 'rgba(15,23,42,0.12)';
  ctx.lineWidth = 1;
  ctx.strokeRect(0, 0, page.width, page.height);

  ctx.restore();
}

function drawRevisionCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
) {
  const rx = Math.min(x, x + w);
  const ry = Math.min(y, y + h);
  const rw = Math.abs(w);
  const rh = Math.abs(h);
  const arcStep = 22;

  ctx.beginPath();
  // Top edge
  const cols = Math.max(2, Math.round(rw / arcStep));
  const dx = rw / cols;
  for (let i = 0; i < cols; i++) {
    const cx = rx + i * dx + dx / 2;
    ctx.arc(cx, ry, dx / 2, Math.PI, 0, false);
  }
  // Right edge
  const rows = Math.max(2, Math.round(rh / arcStep));
  const dy = rh / rows;
  for (let i = 0; i < rows; i++) {
    const cy = ry + i * dy + dy / 2;
    ctx.arc(rx + rw, cy, dy / 2, -Math.PI / 2, Math.PI / 2, false);
  }
  // Bottom edge
  for (let i = cols - 1; i >= 0; i--) {
    const cx = rx + i * dx + dx / 2;
    ctx.arc(cx, ry + rh, dx / 2, 0, Math.PI, false);
  }
  // Left edge
  for (let i = rows - 1; i >= 0; i--) {
    const cy = ry + i * dy + dy / 2;
    ctx.arc(rx, cy, dy / 2, Math.PI / 2, -Math.PI / 2, false);
  }
  ctx.closePath();
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  size: number
) {
  const angle = Math.atan2(y2 - y1, x2 - x1);
  const headLen = Math.max(10, size * 4.2);
  ctx.beginPath();
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle - Math.PI / 6), y2 - headLen * Math.sin(angle - Math.PI / 6));
  ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - headLen * Math.cos(angle + Math.PI / 6), y2 - headLen * Math.sin(angle + Math.PI / 6));
  ctx.stroke();
}

function drawGraphObject(
  ctx: CanvasRenderingContext2D,
  obj: BoardObject,
  isDarkSurface: boolean
) {
  const cfg = obj.graphConfig;
  if (!cfg) return;
  const { x, y, width, height } = obj;
  const pad = 34;
  const gx = x + pad;
  const gy = y + pad;
  const gw = Math.max(40, width - pad * 2);
  const gh = Math.max(40, height - pad * 2);

  ctx.save();
  // Card surface
  ctx.fillStyle = isDarkSurface ? '#1e293b' : '#ffffff';
  ctx.strokeStyle = isDarkSurface ? '#334155' : '#cbd5e1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, width, height, 10);
  ctx.fill();
  ctx.stroke();

  const toCanvasX = (vx: number) => gx + ((vx - cfg.xMin) / (cfg.xMax - cfg.xMin)) * gw;
  const toCanvasY = (vy: number) => gy + gh - ((vy - cfg.yMin) / (cfg.yMax - cfg.yMin)) * gh;

  // Clip plot area
  ctx.save();
  ctx.beginPath();
  ctx.rect(gx, gy, gw, gh);
  ctx.clip();

  if (cfg.showGrid) {
    ctx.strokeStyle = isDarkSurface ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.28)';
    ctx.lineWidth = 1;
    const xStep = Math.max(1, Math.round((cfg.xMax - cfg.xMin) / 10));
    const yStep = Math.max(1, Math.round((cfg.yMax - cfg.yMin) / 8));
    for (let xv = Math.ceil(cfg.xMin); xv <= cfg.xMax; xv += xStep) {
      const cx = toCanvasX(xv);
      ctx.beginPath();
      ctx.moveTo(cx, gy);
      ctx.lineTo(cx, gy + gh);
      ctx.stroke();
    }
    for (let yv = Math.ceil(cfg.yMin); yv <= cfg.yMax; yv += yStep) {
      const cy = toCanvasY(yv);
      ctx.beginPath();
      ctx.moveTo(gx, cy);
      ctx.lineTo(gx + gw, cy);
      ctx.stroke();
    }
  }

  // Axes
  ctx.strokeStyle = isDarkSurface ? '#94a3b8' : '#334155';
  ctx.lineWidth = 1.6;
  if (cfg.yMin <= 0 && cfg.yMax >= 0) {
    const zeroY = toCanvasY(0);
    ctx.beginPath();
    ctx.moveTo(gx, zeroY);
    ctx.lineTo(gx + gw, zeroY);
    ctx.stroke();
  }
  if (cfg.xMin <= 0 && cfg.xMax >= 0) {
    const zeroX = toCanvasX(0);
    ctx.beginPath();
    ctx.moveTo(zeroX, gy);
    ctx.lineTo(zeroX, gy + gh);
    ctx.stroke();
  }

  // Curves (cached to avoid re-parsing expressions on every pan/zoom)
  for (const eq of cfg.equations) {
    if (!eq.visible || !eq.expression.trim()) continue;
    const segments = getCachedGraphSegments(eq.expression, cfg.xMin, cfg.xMax, cfg.yMin, cfg.yMax, 240);
    ctx.strokeStyle = eq.color;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    for (const seg of segments) {
      ctx.beginPath();
      seg.forEach((pt, idx) => {
        const sx = toCanvasX(pt.x);
        const sy = toCanvasY(pt.y);
        if (idx === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      });
      ctx.stroke();
    }
  }
  ctx.restore();

  // Legend & axis labels
  ctx.font = '500 11px "IBM Plex Mono", monospace';
  ctx.fillStyle = isDarkSurface ? '#cbd5e1' : '#475569';
  ctx.fillText(`x:[${cfg.xMin}, ${cfg.xMax}]`, gx, y + height - 10);
  ctx.fillText(`y:[${cfg.yMin}, ${cfg.yMax}]`, gx + 108, y + height - 10);

  let legendX = gx;
  for (const eq of cfg.equations.filter((e) => e.visible)) {
    ctx.fillStyle = eq.color;
    ctx.fillRect(legendX, y + 11, 10, 10);
    ctx.fillStyle = isDarkSurface ? '#e2e8f0' : '#0f172a';
    const txt = `y = ${eq.expression}`;
    ctx.fillText(txt, legendX + 14, y + 20);
    legendX += Math.min(180, ctx.measureText(txt).width + 28);
  }

  ctx.restore();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = test;
      }
    }
    lines.push(current);
  }
  return lines;
}

export function drawBoardObject(
  ctx: CanvasRenderingContext2D,
  obj: BoardObject,
  options: {
    themeMode: ThemeMode;
    isChalkboard: boolean;
    onAssetLoad?: () => void;
    renderMathFallback?: boolean;
  }
) {
  const isDarkSurface = options.isChalkboard || options.themeMode === 'dark';
  ctx.save();
  ctx.globalAlpha = obj.style.opacity ?? 1;

  // Apply rotation around center when needed
  if (obj.rotation) {
    const b = getObjectBounds(obj);
    const cx = b.minX + b.width / 2;
    const cy = b.minY + b.height / 2;
    ctx.translate(cx, cy);
    ctx.rotate((obj.rotation * Math.PI) / 180);
    ctx.translate(-cx, -cy);
  }

  const dash = getLineDashPattern(obj.style.lineStyle, obj.style.size);
  if (dash.length) ctx.setLineDash(dash);

  const adaptInkColor = (color: string) => {
    const low = color.toLowerCase();
    if (isDarkSurface) {
      if (low === '#0f172a' || low === '#1e293b' || low === '#000000') return '#f1f5f9';
      if (low === '#334155' || low === '#475569') return '#cbd5e1';
    }
    return color;
  };

  switch (obj.type) {
    case 'highlighter': {
      if (obj.points && obj.points.length > 1) {
        if (!isDarkSurface && obj.style.behindText !== false) {
          ctx.globalCompositeOperation = 'multiply';
        } else if (isDarkSurface) {
          ctx.globalAlpha = Math.min(obj.style.opacity ?? 0.5, 0.28);
        }
        ctx.strokeStyle = obj.style.color;
        ctx.lineWidth = obj.style.size;
        ctx.lineCap = 'butt';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        obj.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.stroke();
      }
      break;
    }

    case 'freehand':
    case 'signature': {
      if (obj.points && obj.points.length > 0) {
        ctx.fillStyle = adaptInkColor(obj.style.color);
        ctx.fill(getCachedFreehandPath(obj.points, obj.style.size));
      }
      break;
    }

    case 'calligraphy': {
      // Single cached Path2D with rotated elliptical nib stamps (avoids hundreds of save/restore calls)
      if (obj.points && obj.points.length > 1) {
        ctx.fillStyle = adaptInkColor(obj.style.color);
        ctx.fill(getCachedCalligraphyPath(obj.points, obj.style.size));
      }
      break;
    }

    case 'line':
    case 'arrow':
    case 'underline':
    case 'strikethrough': {
      if (obj.points && obj.points.length >= 2) {
        const p1 = obj.points[0];
        const p2 = obj.points[obj.points.length - 1];
        ctx.strokeStyle = adaptInkColor(obj.style.color);
        ctx.lineWidth = obj.style.size;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1[0], p1[1]);
        ctx.lineTo(p2[0], p2[1]);
        ctx.stroke();

        if (obj.type === 'arrow') {
          ctx.setLineDash([]);
          drawArrowHead(ctx, p1[0], p1[1], p2[0], p2[1], obj.style.size);
        }
      }
      break;
    }

    case 'rect': {
      if (obj.style.fillColor && obj.style.fillColor !== 'transparent') {
        ctx.fillStyle = obj.style.fillColor;
        ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
      }
      ctx.strokeStyle = adaptInkColor(obj.style.color);
      ctx.lineWidth = obj.style.size;
      ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
      break;
    }

    case 'redaction': {
      ctx.setLineDash([]);
      ctx.fillStyle = '#09090b';
      ctx.fillRect(obj.x, obj.y, obj.width, obj.height);
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 1;
      ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
      if (obj.width > 64 && obj.height > 18) {
        ctx.fillStyle = '#a1a1aa';
        ctx.font = '600 10px "IBM Plex Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('REDACTED', obj.x + obj.width / 2, obj.y + obj.height / 2);
      }
      break;
    }

    case 'ellipse': {
      ctx.beginPath();
      ctx.ellipse(
        obj.x + obj.width / 2,
        obj.y + obj.height / 2,
        Math.abs(obj.width) / 2,
        Math.abs(obj.height) / 2,
        0,
        0,
        Math.PI * 2
      );
      if (obj.style.fillColor && obj.style.fillColor !== 'transparent') {
        ctx.fillStyle = obj.style.fillColor;
        ctx.fill();
      }
      ctx.strokeStyle = adaptInkColor(obj.style.color);
      ctx.lineWidth = obj.style.size;
      ctx.stroke();
      break;
    }

    case 'polygon': {
      if (obj.points && obj.points.length >= 2) {
        ctx.beginPath();
        obj.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.closePath();
        if (obj.style.fillColor && obj.style.fillColor !== 'transparent') {
          ctx.fillStyle = obj.style.fillColor;
          ctx.fill();
        }
        ctx.strokeStyle = adaptInkColor(obj.style.color);
        ctx.lineWidth = obj.style.size;
        ctx.stroke();
      }
      break;
    }

    case 'cloud': {
      drawRevisionCloud(ctx, obj.x, obj.y, obj.width, obj.height);
      ctx.fillStyle = isDarkSurface ? 'rgba(220,38,38,0.08)' : 'rgba(220,38,38,0.05)';
      ctx.fill();
      ctx.strokeStyle = obj.style.color;
      ctx.lineWidth = obj.style.size;
      ctx.stroke();
      if (obj.text) {
        ctx.fillStyle = obj.style.color;
        ctx.font = `600 ${obj.style.fontSize || 13}px "DM Sans", sans-serif`;
        const lines = wrapTextLines(ctx, obj.text, Math.max(80, obj.width - 28));
        lines.forEach((line, idx) => {
          ctx.fillText(line, obj.x + 16, obj.y + 26 + idx * 18);
        });
      }
      break;
    }

    case 'callout': {
      const anchor = obj.calloutAnchor || { x: obj.x + obj.width / 2, y: obj.y - 36 };
      const boxCx = obj.x + obj.width / 2;
      const boxCy = obj.y + obj.height / 2;
      // Leader line
      ctx.strokeStyle = obj.style.color;
      ctx.lineWidth = obj.style.size;
      ctx.beginPath();
      ctx.moveTo(boxCx, boxCy);
      ctx.lineTo(anchor.x, anchor.y);
      ctx.stroke();
      // Anchor target dot
      ctx.fillStyle = obj.style.color;
      ctx.beginPath();
      ctx.arc(anchor.x, anchor.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      // Callout box
      ctx.fillStyle = isDarkSurface ? '#1e293b' : obj.style.fillColor || '#fffbeb';
      ctx.strokeStyle = obj.style.color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(obj.x, obj.y, obj.width, obj.height, 8);
      ctx.fill();
      ctx.stroke();
      if (obj.text) {
        ctx.fillStyle = isDarkSurface ? '#f8fafc' : '#0f172a';
        ctx.font = `500 ${obj.style.fontSize || 14}px "DM Sans", sans-serif`;
        const lines = wrapTextLines(ctx, obj.text, Math.max(80, obj.width - 24));
        lines.forEach((line, idx) => {
          ctx.fillText(line, obj.x + 12, obj.y + 24 + idx * 19);
        });
      }
      break;
    }

    case 'sticky': {
      ctx.save();
      ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = obj.style.fillColor || '#fef9c3';
      ctx.beginPath();
      ctx.roundRect(obj.x, obj.y, obj.width, obj.height, 6);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = 'rgba(202, 138, 4, 0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
      if (obj.text) {
        ctx.fillStyle = '#1e293b';
        ctx.font = `500 ${obj.style.fontSize || 14}px "DM Sans", sans-serif`;
        const lines = wrapTextLines(ctx, obj.text, Math.max(60, obj.width - 24));
        lines.forEach((line, idx) => {
          ctx.fillText(line, obj.x + 12, obj.y + 24 + idx * 19);
        });
      }
      break;
    }

    case 'text': {
      if (obj.text) {
        const fs = obj.style.fontSize || 18;
        ctx.fillStyle = adaptInkColor(obj.style.color);
        ctx.font = `${fs >= 22 ? 700 : 500} ${fs}px "Plus Jakarta Sans", "DM Sans", sans-serif`;
        const lines = wrapTextLines(ctx, obj.text, Math.max(120, obj.width || 420));
        lines.forEach((line, idx) => {
          ctx.fillText(line, obj.x, obj.y + fs + idx * (fs * 1.32));
        });
      }
      break;
    }

    case 'measurement_length':
    case 'measurement_polylength': {
      if (obj.points && obj.points.length >= 2) {
        ctx.strokeStyle = obj.style.color;
        ctx.lineWidth = Math.max(2, obj.style.size);
        ctx.beginPath();
        obj.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.stroke();

        // Dimension endpoint markers
        ctx.setLineDash([]);
        ctx.fillStyle = obj.style.color;
        for (const pt of obj.points) {
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 4, 0, Math.PI * 2);
          ctx.fill();
        }

        // Crisp engineering measurement readout tag
        if (obj.computedFormatted) {
          const pA = obj.points[0];
          const pB = obj.points[obj.points.length - 1];
          const midX = (pA[0] + pB[0]) / 2;
          const midY = (pA[1] + pB[1]) / 2 - 14;
          const labelText =
            obj.computedAngleDeg !== undefined && obj.points.length === 2
              ? `${obj.computedFormatted} · ${obj.computedAngleDeg}°`
              : obj.computedFormatted;
          ctx.font = '600 12px "IBM Plex Mono", monospace';
          const tw = ctx.measureText(labelText).width;
          ctx.fillStyle = isDarkSurface ? '#0f172a' : '#ffffff';
          ctx.strokeStyle = obj.style.color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(midX - tw / 2 - 8, midY - 12, tw + 16, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = obj.style.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(labelText, midX, midY - 1);
        }
      }
      break;
    }

    case 'measurement_area': {
      if (obj.points && obj.points.length >= 2) {
        ctx.beginPath();
        obj.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p[0], p[1]);
          else ctx.lineTo(p[0], p[1]);
        });
        ctx.closePath();
        ctx.fillStyle = obj.style.fillColor || 'rgba(5, 150, 105, 0.14)';
        ctx.fill();
        ctx.strokeStyle = obj.style.color;
        ctx.lineWidth = Math.max(2, obj.style.size);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = obj.style.color;
        for (const pt of obj.points) {
          ctx.beginPath();
          ctx.arc(pt[0], pt[1], 3.5, 0, Math.PI * 2);
          ctx.fill();
        }

        if (obj.computedFormatted) {
          const cx = obj.points.reduce((s, p) => s + p[0], 0) / obj.points.length;
          const cy = obj.points.reduce((s, p) => s + p[1], 0) / obj.points.length;
          ctx.font = '600 12px "IBM Plex Mono", monospace';
          const tw = ctx.measureText(obj.computedFormatted).width;
          ctx.fillStyle = isDarkSurface ? '#0f172a' : '#ffffff';
          ctx.strokeStyle = obj.style.color;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(cx - tw / 2 - 8, cy - 11, tw + 16, 22, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = obj.style.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(obj.computedFormatted, cx, cy);
        }
      }
      break;
    }

    case 'graph': {
      drawGraphObject(ctx, obj, isDarkSurface);
      break;
    }

    case 'math': {
      // Backdrop box rendered on canvas; rich KaTeX HTML renders cleanly in DOM overlay,
      // and fallback text draws during headless PNG/PDF export
      ctx.fillStyle = isDarkSurface ? 'rgba(30, 41, 59, 0.9)' : '#f8fafc';
      ctx.strokeStyle = isDarkSurface ? '#334155' : '#e2e8f0';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(obj.x, obj.y, obj.width, obj.height, 8);
      ctx.fill();
      ctx.stroke();
      if (options.renderMathFallback && obj.latex) {
        ctx.fillStyle = isDarkSurface ? '#f1f5f9' : '#0f172a';
        ctx.font = '500 15px "IBM Plex Mono", monospace';
        ctx.fillText(obj.latex, obj.x + 14, obj.y + obj.height / 2 + 5);
      }
      break;
    }

    case 'diagram': {
      if (obj.svgMarkup) {
        const img = getCachedImage(getSvgDataUrl(obj.svgMarkup), options.onAssetLoad);
        if (img) {
          ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
        } else {
          ctx.strokeStyle = '#94a3b8';
          ctx.strokeRect(obj.x, obj.y, obj.width, obj.height);
        }
      }
      break;
    }

    case 'image': {
      if (obj.imageDataUrl) {
        const img = getCachedImage(obj.imageDataUrl, options.onAssetLoad);
        if (img) {
          ctx.drawImage(img, obj.x, obj.y, obj.width, obj.height);
        }
      }
      break;
    }

    case 'hyperlink':
    case 'bookmark': {
      const isLink = obj.type === 'hyperlink';
      ctx.fillStyle = isDarkSurface ? '#1e293b' : isLink ? '#eff6ff' : '#f8fafc';
      ctx.strokeStyle = isLink ? '#2563eb' : '#475569';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(obj.x, obj.y, obj.width, obj.height, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = isLink ? (isDarkSurface ? '#60a5fa' : '#1d4ed8') : isDarkSurface ? '#e2e8f0' : '#0f172a';
      ctx.font = '600 13px "DM Sans", sans-serif';
      ctx.textBaseline = 'middle';
      const prefix = isLink ? '↗ ' : '§ ';
      ctx.fillText(prefix + (obj.text || obj.url || obj.label || 'Link'), obj.x + 12, obj.y + obj.height / 2);
      break;
    }

    case 'audio': {
      ctx.fillStyle = isDarkSurface ? '#1e293b' : '#ffffff';
      ctx.strokeStyle = '#0284c7';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(obj.x, obj.y, obj.width, obj.height, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.arc(obj.x + 22, obj.y + obj.height / 2, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(obj.x + 19, obj.y + obj.height / 2 - 5);
      ctx.lineTo(obj.x + 27, obj.y + obj.height / 2);
      ctx.lineTo(obj.x + 19, obj.y + obj.height / 2 + 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = isDarkSurface ? '#f1f5f9' : '#0f172a';
      ctx.font = '600 12px "DM Sans", sans-serif';
      ctx.textBaseline = 'middle';
      const dur = obj.audioDuration ? `${obj.audioDuration.toFixed(1)}s` : 'Audio';
      ctx.fillText(`${obj.label || 'Voice Note'} (${dur})`, obj.x + 40, obj.y + obj.height / 2);
      break;
    }
  }

  ctx.restore();
}

function loadSvgImage(svgMarkup: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = getSvgDataUrl(svgMarkup);
  });
}

/**
 * Renders a complete page onto an offscreen canvas (used for multi-page PDF & PNG export).
 */
export async function renderPageSnapshotDataUrl(
  page: BoardPage,
  themeMode: ThemeMode
): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = page.width;
  canvas.height = page.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const isChalkboard = page.background === 'chalkboard';
  const isDarkSurface = isChalkboard || themeMode === 'dark';

  drawPageBackground(ctx, page, themeMode);

  // Separate behind-text highlighters first, then regular objects by layer
  const behindHighlights = page.objects
    .filter((o) => o.type === 'highlighter' && o.style.behindText !== false)
    .sort((a, b) => a.layer - b.layer);
  const regularObjects = page.objects
    .filter((o) => !(o.type === 'highlighter' && o.style.behindText !== false))
    .sort((a, b) => a.layer - b.layer);

  for (const obj of behindHighlights) {
    drawBoardObject(ctx, obj, {
      themeMode,
      isChalkboard,
      renderMathFallback: false,
    });
  }

  const hasMath = regularObjects.some((o) => o.type === 'math' && Boolean(o.latex));
  if (hasMath) {
    (globalThis as Record<string, unknown>).PACKAGE_VERSION = '3.2.1';
  }
  const mathRenderer = hasMath ? await import('./latexToSvg') : null;

  for (const obj of regularObjects) {
    drawBoardObject(ctx, obj, {
      themeMode,
      isChalkboard,
      renderMathFallback: !mathRenderer,
    });

    if (obj.type === 'math' && obj.latex && mathRenderer) {
      try {
        const rendered = mathRenderer.latexToVectorSvg(obj.latex, {
          fontSize: obj.style.fontSize || 18,
          color: isDarkSurface ? '#f1f5f9' : '#0f172a',
          display: true,
        });
        const availW = Math.max(24, obj.width - 32);
        const availH = Math.max(20, obj.height - 20);
        const fitScale = Math.min(1.15, availW / rendered.widthPx, availH / rendered.heightPx);
        const drawW = rendered.widthPx * fitScale;
        const drawH = rendered.heightPx * fitScale;
        const drawX = obj.x + (obj.width - drawW) / 2;
        const drawY = obj.y + (obj.height - drawH) / 2;
        const img = await loadSvgImage(rendered.svg);
        if (img) {
          ctx.drawImage(img, drawX, drawY, drawW, drawH);
        }
      } catch {
        drawBoardObject(ctx, obj, {
          themeMode,
          isChalkboard,
          renderMathFallback: true,
        });
      }
    }
  }

  return canvas.toDataURL('image/png');
}
