import getStroke from 'perfect-freehand';
import { BoardObject, BoardPage, ThemeMode, WhiteboardDocument } from '../types/whiteboard';
import { createId } from './boardState';
import { getLineDashPattern } from './geometryEngine';
import { sampleFunction } from './mathParser';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getSvgPathDataFromStroke(stroke: number[][]): string {
  if (!stroke.length) return '';
  const parts: string[] = [`M${stroke[0][0].toFixed(1)},${stroke[0][1].toFixed(1)}`];
  for (let i = 0; i < stroke.length - 1; i++) {
    const p0 = stroke[i];
    const p1 = stroke[i + 1];
    const midX = ((p0[0] + p1[0]) / 2).toFixed(1);
    const midY = ((p0[1] + p1[1]) / 2).toFixed(1);
    parts.push(`Q${p0[0].toFixed(1)},${p0[1].toFixed(1)} ${midX},${midY}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function wrapTextForSvg(text: string, maxWidth: number, fontSize: number): string[] {
  const approxCharWidth = fontSize * 0.56;
  const maxChars = Math.max(8, Math.floor(maxWidth / Math.max(4, approxCharWidth)));
  const lines: string[] = [];
  for (const para of text.split('\n')) {
    const words = para.split(' ');
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > maxChars && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    lines.push(current);
  }
  return lines;
}

function buildBackgroundSvgElements(page: BoardPage, isDarkUi: boolean): string[] {
  const isChalk = page.background === 'chalkboard';
  const bgColor = isChalk ? '#162722' : isDarkUi ? '#0f172a' : '#ffffff';
  const out: string[] = [`<rect width="${page.width}" height="${page.height}" fill="${bgColor}" />`];

  if (page.backgroundImage) {
    out.push(
      `<image href="${page.backgroundImage}" x="0" y="0" width="${page.width}" height="${page.height}" preserveAspectRatio="none" />`
    );
  }

  if (page.background === 'ruled') {
    const lineColor = isDarkUi ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.28)';
    const paths: string[] = [];
    for (let y = 40; y < page.height; y += 34) {
      paths.push(`M0,${y} H${page.width}`);
    }
    out.push(`<path d="${paths.join(' ')}" stroke="${lineColor}" stroke-width="1" fill="none" />`);
    out.push(
      `<line x1="76" y1="0" x2="76" y2="${page.height}" stroke="rgba(239,68,68,0.22)" stroke-width="1" />`
    );
  } else if (page.background === 'dot') {
    const dotColor = isDarkUi ? 'rgba(148,163,184,0.28)' : 'rgba(100,116,139,0.32)';
    const dots: string[] = [];
    for (let x = 24; x < page.width; x += 28) {
      for (let y = 24; y < page.height; y += 28) {
        dots.push(`<rect x="${x - 1}" y="${y - 1}" width="2" height="2" fill="${dotColor}" />`);
      }
    }
    out.push(`<g>${dots.join('')}</g>`);
  } else if (page.background === 'graph') {
    const step = 28;
    const minorColor = isDarkUi ? 'rgba(148,163,184,0.1)' : 'rgba(148,163,184,0.2)';
    const majorColor = isDarkUi ? 'rgba(148,163,184,0.2)' : 'rgba(100,116,139,0.3)';
    const minor: string[] = [];
    const major: string[] = [];
    for (let x = 0; x <= page.width; x += step) {
      (x % (step * 5) === 0 ? major : minor).push(`M${x},0 V${page.height}`);
    }
    for (let y = 0; y <= page.height; y += step) {
      (y % (step * 5) === 0 ? major : minor).push(`M0,${y} H${page.width}`);
    }
    if (minor.length) {
      out.push(`<path d="${minor.join(' ')}" stroke="${minorColor}" stroke-width="1" fill="none" />`);
    }
    if (major.length) {
      out.push(`<path d="${major.join(' ')}" stroke="${majorColor}" stroke-width="1" fill="none" />`);
    }
  }

  return out;
}

function buildGraphSvg(obj: BoardObject, isDarkSurface: boolean, clipIndex: number): string {
  const cfg = obj.graphConfig;
  if (!cfg) return '';
  const { x, y, width, height } = obj;
  const pad = 34;
  const gx = x + pad;
  const gy = y + pad;
  const gw = Math.max(40, width - pad * 2);
  const gh = Math.max(40, height - pad * 2);
  const clipId = `graph-clip-${clipIndex}`;

  const toX = (vx: number) => gx + ((vx - cfg.xMin) / (cfg.xMax - cfg.xMin)) * gw;
  const toY = (vy: number) => gy + gh - ((vy - cfg.yMin) / (cfg.yMax - cfg.yMin)) * gh;

  const parts: string[] = [
    `<defs><clipPath id="${clipId}"><rect x="${gx}" y="${gy}" width="${gw}" height="${gh}" /></clipPath></defs>`,
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="10" fill="${isDarkSurface ? '#1e293b' : '#ffffff'}" stroke="${isDarkSurface ? '#334155' : '#cbd5e1'}" stroke-width="1.5" />`,
  ];

  const plotParts: string[] = [];
  if (cfg.showGrid) {
    const gridColor = isDarkSurface ? 'rgba(148,163,184,0.16)' : 'rgba(148,163,184,0.28)';
    const xStep = Math.max(1, Math.round((cfg.xMax - cfg.xMin) / 10));
    const yStep = Math.max(1, Math.round((cfg.yMax - cfg.yMin) / 8));
    const gridD: string[] = [];
    for (let xv = Math.ceil(cfg.xMin); xv <= cfg.xMax; xv += xStep) {
      gridD.push(`M${toX(xv).toFixed(1)},${gy} V${gy + gh}`);
    }
    for (let yv = Math.ceil(cfg.yMin); yv <= cfg.yMax; yv += yStep) {
      gridD.push(`M${gx},${toY(yv).toFixed(1)} H${gx + gw}`);
    }
    if (gridD.length) {
      plotParts.push(`<path d="${gridD.join(' ')}" stroke="${gridColor}" stroke-width="1" fill="none" />`);
    }
  }

  const axisColor = isDarkSurface ? '#94a3b8' : '#334155';
  if (cfg.yMin <= 0 && cfg.yMax >= 0) {
    const zy = toY(0).toFixed(1);
    plotParts.push(`<line x1="${gx}" y1="${zy}" x2="${gx + gw}" y2="${zy}" stroke="${axisColor}" stroke-width="1.6" />`);
  }
  if (cfg.xMin <= 0 && cfg.xMax >= 0) {
    const zx = toX(0).toFixed(1);
    plotParts.push(`<line x1="${zx}" y1="${gy}" x2="${zx}" y2="${gy + gh}" stroke="${axisColor}" stroke-width="1.6" />`);
  }

  for (const eq of cfg.equations) {
    if (!eq.visible || !eq.expression.trim()) continue;
    const segments = sampleFunction(eq.expression, cfg.xMin, cfg.xMax, cfg.yMin, cfg.yMax, 240);
    for (const seg of segments) {
      if (seg.length < 2) continue;
      const d = seg
        .map((pt, idx) => `${idx === 0 ? 'M' : 'L'}${toX(pt.x).toFixed(1)},${toY(pt.y).toFixed(1)}`)
        .join(' ');
      plotParts.push(
        `<path d="${d}" fill="none" stroke="${eq.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`
      );
    }
  }

  parts.push(`<g clip-path="url(#${clipId})">${plotParts.join('')}</g>`);

  const labelFill = isDarkSurface ? '#cbd5e1' : '#475569';
  parts.push(
    `<text x="${gx}" y="${y + height - 10}" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="500" fill="${labelFill}">x:[${cfg.xMin}, ${cfg.xMax}]</text>`,
    `<text x="${gx + 108}" y="${y + height - 10}" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="500" fill="${labelFill}">y:[${cfg.yMin}, ${cfg.yMax}]</text>`
  );

  let legendX = gx;
  for (const eq of cfg.equations.filter((e) => e.visible)) {
    const txt = `y = ${eq.expression}`;
    parts.push(
      `<rect x="${legendX}" y="${y + 11}" width="10" height="10" fill="${eq.color}" />`,
      `<text x="${legendX + 14}" y="${y + 20}" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="500" fill="${isDarkSurface ? '#e2e8f0' : '#0f172a'}">${escapeXml(txt)}</text>`
    );
    legendX += Math.min(180, txt.length * 7 + 28);
  }

  return `<g>${parts.join('')}</g>`;
}

function buildRevisionCloudPath(x: number, y: number, w: number, h: number): string {
  const rx = Math.min(x, x + w);
  const ry = Math.min(y, y + h);
  const rw = Math.abs(w);
  const rh = Math.abs(h);
  const arcStep = 22;
  const cols = Math.max(2, Math.round(rw / arcStep));
  const rows = Math.max(2, Math.round(rh / arcStep));
  const dx = rw / cols;
  const dy = rh / rows;
  const segs: string[] = [`M${rx.toFixed(1)},${ry.toFixed(1)}`];

  for (let i = 0; i < cols; i++) {
    const x2 = rx + (i + 1) * dx;
    segs.push(`A${(dx / 2).toFixed(1)},${(dx / 2).toFixed(1)} 0 0 1 ${x2.toFixed(1)},${ry.toFixed(1)}`);
  }
  for (let i = 0; i < rows; i++) {
    const y2 = ry + (i + 1) * dy;
    segs.push(`A${(dy / 2).toFixed(1)},${(dy / 2).toFixed(1)} 0 0 1 ${(rx + rw).toFixed(1)},${y2.toFixed(1)}`);
  }
  for (let i = cols - 1; i >= 0; i--) {
    const x2 = rx + i * dx;
    segs.push(`A${(dx / 2).toFixed(1)},${(dx / 2).toFixed(1)} 0 0 1 ${x2.toFixed(1)},${(ry + rh).toFixed(1)}`);
  }
  for (let i = rows - 1; i >= 0; i--) {
    const y2 = ry + i * dy;
    segs.push(`A${(dy / 2).toFixed(1)},${(dy / 2).toFixed(1)} 0 0 1 ${rx.toFixed(1)},${y2.toFixed(1)}`);
  }
  segs.push('Z');
  return segs.join(' ');
}

export async function exportPageToSVG(page: BoardPage, themeMode: ThemeMode = 'light'): Promise<string> {
  const isDarkUi = themeMode === 'dark';
  const isDarkSurface = page.background === 'chalkboard' || isDarkUi;

  const adaptInk = (color: string) => {
    const low = color.toLowerCase();
    if (isDarkSurface) {
      if (low === '#0f172a' || low === '#1e293b' || low === '#000000') return '#f1f5f9';
      if (low === '#334155' || low === '#475569') return '#cbd5e1';
    }
    return color;
  };

  const elements: string[] = buildBackgroundSvgElements(page, isDarkUi);

  // Lazy-load MathJax TeX-to-SVG only if the page contains mathematical equations
  const hasMath = page.objects.some((o) => o.type === 'math' && Boolean(o.latex));
  if (hasMath) {
    (globalThis as Record<string, unknown>).PACKAGE_VERSION = '3.2.1';
  }
  const mathRenderer = hasMath ? await import('./latexToSvg') : null;

  // Match live canvas layer order: behind-text highlighters first, then regular objects by layer
  const behindHighlights = page.objects
    .filter((o) => o.type === 'highlighter' && o.style.behindText !== false)
    .sort((a, b) => a.layer - b.layer);
  const regularObjects = page.objects
    .filter((o) => !(o.type === 'highlighter' && o.style.behindText !== false))
    .sort((a, b) => a.layer - b.layer);
  const ordered = [...behindHighlights, ...regularObjects];

  let graphCounter = 0;
  let mathCounter = 0;

  for (const obj of ordered) {
    const dash = getLineDashPattern(obj.style.lineStyle, obj.style.size).join(' ');
    const dashAttr = dash ? ` stroke-dasharray="${dash}"` : '';
    const opacityAttr = ` opacity="${obj.style.opacity ?? 1}"`;
    const ink = adaptInk(obj.style.color);

    if (obj.type === 'highlighter' && obj.points && obj.points.length > 1) {
      const d = obj.points
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
        .join(' ');
      const op = isDarkSurface ? Math.min(obj.style.opacity ?? 0.5, 0.28) : (obj.style.opacity ?? 0.5);
      const blend = !isDarkSurface && obj.style.behindText !== false ? ' style="mix-blend-mode:multiply"' : '';
      elements.push(
        `<path d="${d}" fill="none" stroke="${obj.style.color}" stroke-width="${obj.style.size}" stroke-linecap="butt" stroke-linejoin="round" opacity="${op}"${blend} />`
      );
    } else if ((obj.type === 'freehand' || obj.type === 'signature') && obj.points && obj.points.length > 0) {
      const strokeInput = obj.points.map(([x, y, p]) => (p !== undefined ? [x, y, p] : [x, y]));
      const stroke = getStroke(strokeInput, {
        size: obj.style.size * 2.1,
        thinning: 0.55,
        smoothing: 0.55,
        streamline: 0.5,
        simulatePressure: obj.points.every((p) => p[2] === undefined || p[2] === 0.5),
      });
      const d = getSvgPathDataFromStroke(stroke);
      if (d) {
        elements.push(`<path d="${d}" fill="${ink}"${opacityAttr} />`);
      }
    } else if (obj.type === 'calligraphy' && obj.points && obj.points.length > 1) {
      const d = obj.points
        .map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`)
        .join(' ');
      elements.push(
        `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${Math.max(3, obj.style.size * 1.8)}" stroke-linecap="square" stroke-linejoin="round"${opacityAttr} />`
      );
    } else if ((obj.type === 'line' || obj.type === 'arrow' || obj.type === 'underline' || obj.type === 'strikethrough') && obj.points && obj.points.length >= 2) {
      const [p1, p2] = [obj.points[0], obj.points[obj.points.length - 1]];
      elements.push(
        `<line x1="${p1[0]}" y1="${p1[1]}" x2="${p2[0]}" y2="${p2[1]}" stroke="${ink}" stroke-width="${obj.style.size}" stroke-linecap="round"${dashAttr}${opacityAttr} />`
      );
      if (obj.type === 'arrow') {
        const angle = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
        const headLen = Math.max(10, obj.style.size * 4.2);
        const ax1 = p2[0] - headLen * Math.cos(angle - Math.PI / 6);
        const ay1 = p2[1] - headLen * Math.sin(angle - Math.PI / 6);
        const ax2 = p2[0] - headLen * Math.cos(angle + Math.PI / 6);
        const ay2 = p2[1] - headLen * Math.sin(angle + Math.PI / 6);
        elements.push(
          `<path d="M${ax1.toFixed(1)},${ay1.toFixed(1)} L${p2[0].toFixed(1)},${p2[1].toFixed(1)} L${ax2.toFixed(1)},${ay2.toFixed(1)}" fill="none" stroke="${ink}" stroke-width="${obj.style.size}" stroke-linecap="round" stroke-linejoin="round"${opacityAttr} />`
        );
      }
    } else if (obj.type === 'rect' || obj.type === 'redaction') {
      const fill = obj.type === 'redaction' ? '#09090b' : obj.style.fillColor || 'none';
      const stroke = obj.type === 'redaction' ? '#09090b' : ink;
      elements.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" fill="${fill}" stroke="${stroke}" stroke-width="${obj.style.size}"${dashAttr}${opacityAttr} />`
      );
    } else if (obj.type === 'ellipse') {
      elements.push(
        `<ellipse cx="${obj.x + obj.width / 2}" cy="${obj.y + obj.height / 2}" rx="${Math.abs(obj.width) / 2}" ry="${Math.abs(obj.height) / 2}" fill="${obj.style.fillColor || 'none'}" stroke="${ink}" stroke-width="${obj.style.size}"${dashAttr}${opacityAttr} />`
      );
    } else if (obj.type === 'cloud') {
      const d = buildRevisionCloudPath(obj.x, obj.y, obj.width, obj.height);
      elements.push(
        `<path d="${d}" fill="${obj.style.fillColor || 'rgba(220,38,38,0.06)'}" stroke="${ink}" stroke-width="${Math.max(2, obj.style.size)}"${opacityAttr} />`
      );
    } else if ((obj.type === 'polygon' || obj.type === 'measurement_area') && obj.points && obj.points.length >= 3) {
      const pts = obj.points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      elements.push(
        `<polygon points="${pts}" fill="${obj.style.fillColor || 'none'}" stroke="${ink}" stroke-width="${obj.style.size}"${dashAttr}${opacityAttr} />`
      );
      if (obj.computedFormatted) {
        const cx = obj.points.reduce((s, p) => s + p[0], 0) / obj.points.length;
        const cy = obj.points.reduce((s, p) => s + p[1], 0) / obj.points.length;
        elements.push(
          `<text x="${cx}" y="${cy}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="13" font-weight="600" fill="${ink}">${escapeXml(obj.computedFormatted)}</text>`
        );
      }
    } else if ((obj.type === 'measurement_length' || obj.type === 'measurement_polylength') && obj.points && obj.points.length >= 2) {
      const pts = obj.points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
      const circles = obj.points
        .map((p) => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="3.5" fill="${ink}" />`)
        .join('');
      elements.push(
        `<g${opacityAttr}><polyline points="${pts}" fill="none" stroke="${ink}" stroke-width="${obj.style.size}"${dashAttr} />${circles}</g>`
      );
      if (obj.computedFormatted) {
        const pStart = obj.points[0];
        const pEnd = obj.points[obj.points.length - 1];
        const midX = obj.points.length === 2 ? (pStart[0] + pEnd[0]) / 2 : obj.points[Math.floor(obj.points.length / 2)][0];
        const midY = obj.points.length === 2 ? (pStart[1] + pEnd[1]) / 2 : obj.points[Math.floor(obj.points.length / 2)][1];
        const badgeText =
          obj.computedAngleDeg !== undefined
            ? `${obj.computedFormatted} · ${obj.computedAngleDeg}°`
            : obj.computedFormatted;
        const badgeW = Math.max(76, badgeText.length * 7.6 + 16);
        const badgeY = midY - 26;
        elements.push(
          `<g><rect x="${(midX - badgeW / 2).toFixed(1)}" y="${badgeY.toFixed(1)}" width="${badgeW.toFixed(1)}" height="21" rx="6" fill="${isDarkSurface ? '#0f172a' : '#ffffff'}" stroke="${ink}" stroke-width="1.4" /><text x="${midX.toFixed(1)}" y="${(badgeY + 14.5).toFixed(1)}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="12" font-weight="600" fill="${ink}">${escapeXml(badgeText)}</text></g>`
        );
      }
    } else if (obj.type === 'math') {
      const cardFill = isDarkSurface ? '#1e293b' : '#f8fafc';
      const cardStroke = isDarkSurface ? '#334155' : '#e2e8f0';
      const mathColor = isDarkSurface ? '#f1f5f9' : '#0f172a';
      elements.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="8" fill="${cardFill}" stroke="${cardStroke}" stroke-width="1.2"${opacityAttr} />`
      );
      if (obj.latex && mathRenderer) {
        try {
          const embeddedMath = mathRenderer.buildEmbeddedMathSvg(
            obj.latex,
            { x: obj.x, y: obj.y, width: obj.width, height: obj.height },
            {
              fontSize: obj.style.fontSize || 18,
              color: mathColor,
              idPrefix: `m${++mathCounter}`,
            }
          );
          elements.push(embeddedMath);
        } catch {
          const fontSize = obj.style.fontSize || 16;
          elements.push(
            `<text x="${obj.x + obj.width / 2}" y="${obj.y + obj.height / 2 + fontSize * 0.35}" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="${fontSize}" fill="${mathColor}">${escapeXml(obj.latex)}</text>`
          );
        }
      }
    } else if (obj.type === 'graph') {
      elements.push(buildGraphSvg(obj, isDarkSurface, ++graphCounter));
    } else if (obj.type === 'callout') {
      const fill = obj.style.fillColor || '#fffbeb';
      const anchor = obj.calloutAnchor;
      const boxCx = obj.x + obj.width / 2;
      const boxCy = obj.y + obj.height / 2;
      if (anchor) {
        elements.push(
          `<line x1="${boxCx.toFixed(1)}" y1="${boxCy.toFixed(1)}" x2="${anchor.x.toFixed(1)}" y2="${anchor.y.toFixed(1)}" stroke="${ink}" stroke-width="2" />`,
          `<circle cx="${anchor.x.toFixed(1)}" cy="${anchor.y.toFixed(1)}" r="4" fill="${ink}" />`
        );
      }
      elements.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="8" fill="${fill}" stroke="${ink}" stroke-width="1.5"${opacityAttr} />`
      );
      const fontSize = obj.style.fontSize || 13;
      const lines = wrapTextForSvg(obj.text || '', obj.width - 20, fontSize);
      const tspans = lines
        .map((line, idx) => `<tspan x="${obj.x + 12}" dy="${idx === 0 ? 0 : fontSize * 1.4}">${escapeXml(line)}</tspan>`)
        .join('');
      elements.push(
        `<text x="${obj.x + 12}" y="${obj.y + fontSize + 10}" font-family="DM Sans, sans-serif" font-size="${fontSize}" fill="#0f172a">${tspans}</text>`
      );
    } else if (obj.type === 'sticky') {
      elements.push(
        `<rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="6" fill="${obj.style.fillColor || '#fef9c3'}" stroke="rgba(180,145,20,0.35)" stroke-width="1"${opacityAttr} />`
      );
      const fontSize = obj.style.fontSize || 13;
      const lines = wrapTextForSvg(obj.text || '', obj.width - 24, fontSize);
      const tspans = lines
        .map((line, idx) => `<tspan x="${obj.x + 12}" dy="${idx === 0 ? 0 : fontSize * 1.42}">${escapeXml(line)}</tspan>`)
        .join('');
      elements.push(
        `<text x="${obj.x + 12}" y="${obj.y + fontSize + 12}" font-family="DM Sans, sans-serif" font-size="${fontSize}" fill="#1e293b">${tspans}</text>`
      );
    } else if (obj.type === 'text') {
      const fontSize = obj.style.fontSize || 16;
      const fontWeight = fontSize >= 20 ? '700' : '500';
      const lines = wrapTextForSvg(obj.text || '', Math.max(80, obj.width), fontSize);
      const tspans = lines
        .map((line, idx) => `<tspan x="${obj.x}" dy="${idx === 0 ? 0 : fontSize * 1.35}">${escapeXml(line)}</tspan>`)
        .join('');
      elements.push(
        `<text x="${obj.x}" y="${obj.y + fontSize}" font-family="DM Sans, sans-serif" font-size="${fontSize}" font-weight="${fontWeight}" fill="${ink}"${opacityAttr}>${tspans}</text>`
      );
    } else if (obj.type === 'bookmark' || obj.type === 'hyperlink') {
      const isLink = obj.type === 'hyperlink';
      const cardFill = isDarkSurface ? '#1e293b' : isLink ? '#eff6ff' : '#f8fafc';
      const cardStroke = isLink ? '#2563eb' : '#475569';
      const textFill = isLink ? (isDarkSurface ? '#60a5fa' : '#1d4ed8') : isDarkSurface ? '#e2e8f0' : '#0f172a';
      const prefix = isLink ? '↗ ' : '§ ';
      elements.push(
        `<g${opacityAttr}><rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="7" fill="${cardFill}" stroke="${cardStroke}" stroke-width="1.4" /><text x="${obj.x + 12}" y="${obj.y + obj.height / 2 + 4.5}" font-family="DM Sans, sans-serif" font-size="13" font-weight="600" fill="${textFill}">${escapeXml(prefix + (obj.text || obj.url || obj.label || 'Link'))}</text></g>`
      );
    } else if (obj.type === 'audio') {
      const dur = obj.audioDuration ? `${obj.audioDuration.toFixed(1)}s` : 'Audio';
      elements.push(
        `<g${opacityAttr}><rect x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" rx="8" fill="${isDarkSurface ? '#1e293b' : '#ffffff'}" stroke="#0284c7" stroke-width="1.6" /><circle cx="${obj.x + 22}" cy="${obj.y + obj.height / 2}" r="11" fill="#0284c7" /><polygon points="${obj.x + 19},${obj.y + obj.height / 2 - 5} ${obj.x + 27},${obj.y + obj.height / 2} ${obj.x + 19},${obj.y + obj.height / 2 + 5}" fill="#ffffff" /><text x="${obj.x + 40}" y="${obj.y + obj.height / 2 + 4}" font-family="DM Sans, sans-serif" font-size="12" font-weight="600" fill="${isDarkSurface ? '#f1f5f9' : '#0f172a'}">${escapeXml(`${obj.label || 'Voice Note'} (${dur})`)}</text></g>`
      );
    } else if (obj.type === 'diagram' && obj.svgMarkup) {
      const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(obj.svgMarkup)}`;
      elements.push(
        `<image href="${encoded}" x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" />`
      );
    } else if (obj.type === 'image' && obj.imageDataUrl) {
      elements.push(
        `<image href="${obj.imageDataUrl}" x="${obj.x}" y="${obj.y}" width="${obj.width}" height="${obj.height}" />`
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${page.width}" height="${page.height}" viewBox="0 0 ${page.width} ${page.height}">\n${elements.join('\n')}\n</svg>`;
}

/**
 * Exports all pages of the whiteboard into a multi-page PDF using pdf-lib,
 * taking high-DPI rendered canvas snapshots per page.
 */
export async function exportDocumentToPDF(
  doc: WhiteboardDocument,
  renderPageToDataUrl: (page: BoardPage) => Promise<string>
): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle(doc.title);
  pdfDoc.setCreator('Palakai Studio');

  for (const page of doc.pages) {
    const dataUrl = await renderPageToDataUrl(page);
    const base64 = dataUrl.split(',')[1];
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const pngImage = await pdfDoc.embedPng(bytes);
    const pdfPage = pdfDoc.addPage([page.width * 0.75, page.height * 0.75]);
    pdfPage.drawImage(pngImage, {
      x: 0,
      y: 0,
      width: page.width * 0.75,
      height: page.height * 0.75,
    });
  }

  return pdfDoc.save();
}

/**
 * Client-side PDF importer using pdfjs-dist.
 * Splits multi-page PDF files into annotatable BoardPage objects with rendered page backgrounds.
 */
export async function importPdfFileAsPages(file: File, maxPages = 12): Promise<BoardPage[]> {
  const pdfjs = await import('pdfjs-dist');
  // Point worker to bundled module worker URL via Vite
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const pageCount = Math.min(pdf.numPages, maxPages);
  const importedPages: BoardPage[] = [];

  for (let i = 1; i <= pageCount; i++) {
    const pdfPage = await pdf.getPage(i);
    const baseViewport = pdfPage.getViewport({ scale: 1 });
    const targetWidth = 1200;
    const scale = targetWidth / baseViewport.width;
    const viewport = pdfPage.getViewport({ scale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await pdfPage.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof pdfPage.render>[0]).promise;
    }

    importedPages.push({
      id: createId('page'),
      title: `${file.name.replace(/\.pdf$/i, '')} — p.${i}`,
      width: canvas.width,
      height: canvas.height,
      rotation: 0,
      background: 'blank',
      backgroundImage: canvas.toDataURL('image/png'),
      scale: { pixelsPerUnit: 37.8, unit: 'cm', preset: '1:1' },
      objects: [],
    });
  }

  return importedPages;
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

export function createImageBoardObject(
  dataUrl: string,
  title: string,
  x: number,
  y: number,
  width: number,
  height: number
): BoardObject {
  return {
    id: createId('img'),
    type: 'image',
    layer: 3,
    x,
    y,
    width,
    height,
    rotation: 0,
    createdAt: Date.now(),
    author: 'Instructor',
    style: { color: '#0f172a', size: 1, opacity: 1 },
    tags: ['media', 'import'],
    label: title,
    imageDataUrl: dataUrl,
  };
}
