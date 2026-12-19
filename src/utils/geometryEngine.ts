import {
  BoardObject,
  LineStyle,
  MeasurementUnit,
  PageScale,
  ViewportState,
} from '../types/whiteboard';

export const SCALE_PRESETS: { label: string; preset: string; pixelsPerUnit: number; unit: MeasurementUnit }[] = [
  { label: '1:1 (px)', preset: '1:1', pixelsPerUnit: 1, unit: 'px' },
  { label: '1:20 (cm)', preset: '1:20', pixelsPerUnit: 85, unit: 'cm' },
  { label: '1:50 (cm)', preset: '1:50', pixelsPerUnit: 42.5, unit: 'cm' },
  { label: '1:100 (m)', preset: '1:100', pixelsPerUnit: 37.8, unit: 'm' },
  { label: '1/4" = 1\' (ft)', preset: '1/4"=1\'', pixelsPerUnit: 48, unit: 'ft' },
  { label: '1:10 (mm)', preset: '1:10', pixelsPerUnit: 12, unit: 'mm' },
];

export const STANDARD_SNAP_ANGLES = [0, 15, 30, 45, 60, 90, 120, 135, 150, 180, -15, -30, -45, -60, -90, -120, -135, -150, -180];

export function screenToWorld(
  screenX: number,
  screenY: number,
  viewport: ViewportState
): { x: number; y: number } {
  return {
    x: (screenX - viewport.x) / viewport.zoom,
    y: (screenY - viewport.y) / viewport.zoom,
  };
}

export function worldToScreen(
  worldX: number,
  worldY: number,
  viewport: ViewportState
): { x: number; y: number } {
  return {
    x: worldX * viewport.zoom + viewport.x,
    y: worldY * viewport.zoom + viewport.y,
  };
}

/**
 * Computes the next viewport when zooming towards a specific screen anchor point (mx, my).
 */
export function computeCursorZoomViewport(
  viewport: ViewportState,
  anchorScreenX: number,
  anchorScreenY: number,
  zoomFactor: number,
  minZoom = 0.25,
  maxZoom = 4
): ViewportState {
  const nextZoom = Math.max(minZoom, Math.min(maxZoom, Number((viewport.zoom * zoomFactor).toFixed(4))));
  const worldX = (anchorScreenX - viewport.x) / viewport.zoom;
  const worldY = (anchorScreenY - viewport.y) / viewport.zoom;
  return {
    x: anchorScreenX - worldX * nextZoom,
    y: anchorScreenY - worldY * nextZoom,
    zoom: nextZoom,
  };
}

/**
 * Computes simultaneous two-finger pinch-to-zoom and midpoint pan from an initial two-finger
 * baseline to the current finger positions (all in container-relative screen pixels).
 */
export function computePinchZoomViewport(
  initialViewport: ViewportState,
  initialP1: { x: number; y: number },
  initialP2: { x: number; y: number },
  currentP1: { x: number; y: number },
  currentP2: { x: number; y: number },
  minZoom = 0.25,
  maxZoom = 4
): ViewportState {
  const initMidX = (initialP1.x + initialP2.x) / 2;
  const initMidY = (initialP1.y + initialP2.y) / 2;
  const currMidX = (currentP1.x + currentP2.x) / 2;
  const currMidY = (currentP1.y + currentP2.y) / 2;

  const initDist = Math.max(10, Math.hypot(initialP2.x - initialP1.x, initialP2.y - initialP1.y));
  const currDist = Math.max(10, Math.hypot(currentP2.x - currentP1.x, currentP2.y - currentP1.y));

  const scaleRatio = currDist / initDist;
  const nextZoom = Math.max(
    minZoom,
    Math.min(maxZoom, Number((initialViewport.zoom * scaleRatio).toFixed(4)))
  );

  // Keep the world coordinate originally under initMid anchored under currMid
  const worldMidX = (initMidX - initialViewport.x) / initialViewport.zoom;
  const worldMidY = (initMidY - initialViewport.y) / initialViewport.zoom;

  return {
    x: currMidX - worldMidX * nextZoom,
    y: currMidY - worldMidY * nextZoom,
    zoom: nextZoom,
  };
}

export function distanceBetween(p1: [number, number, number?], p2: [number, number, number?]): number {
  return Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
}

export function calibrateScaleFromTwoPoints(
  p1: [number, number],
  p2: [number, number],
  realDistance: number,
  unit: MeasurementUnit
): PageScale {
  const pixelDist = distanceBetween(p1, p2);
  if (pixelDist <= 0.001 || realDistance <= 0) {
    throw new Error('Calibration points and real distance must be positive');
  }
  return {
    pixelsPerUnit: Number((pixelDist / realDistance).toFixed(4)),
    unit,
    preset: 'Custom',
  };
}

export function computePolylineLengthPx(points: [number, number, number?][]): number {
  if (points.length < 2) return 0;
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += distanceBetween(points[i - 1], points[i]);
  }
  return total;
}

export function computePolylineLengthReal(points: [number, number, number?][], scale: PageScale): number {
  const px = computePolylineLengthPx(points);
  const ratio = scale.pixelsPerUnit > 0 ? scale.pixelsPerUnit : 1;
  return px / ratio;
}

/**
 * Shoelace formula for polygon area in square pixels, then converted to square real units.
 */
export function computePolygonAreaPx(points: [number, number, number?][]): number {
  if (points.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % points.length];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function computePolygonAreaReal(points: [number, number, number?][], scale: PageScale): number {
  const areaPx = computePolygonAreaPx(points);
  const ratio = scale.pixelsPerUnit > 0 ? scale.pixelsPerUnit : 1;
  return areaPx / (ratio * ratio);
}

export function formatLength(value: number, unit: MeasurementUnit): string {
  const precision = unit === 'px' ? 0 : 2;
  return `${value.toFixed(precision)} ${unit}`;
}

export function formatArea(value: number, unit: MeasurementUnit): string {
  const precision = unit === 'px' ? 0 : 2;
  return `${value.toFixed(precision)} ${unit}²`;
}

export function computeLineAngleDeg(p1: [number, number, number?], p2: [number, number, number?]): number {
  const rad = Math.atan2(p2[1] - p1[1], p2[0] - p1[0]);
  const deg = (rad * 180) / Math.PI;
  return Number(deg.toFixed(1));
}

export function snapAngle(angleDeg: number, thresholdDeg = 5): number {
  const normalized = ((angleDeg + 180) % 360 + 360) % 360 - 180;
  for (const target of STANDARD_SNAP_ANGLES) {
    if (Math.abs(normalized - target) <= thresholdDeg) {
      return target;
    }
  }
  return Number(normalized.toFixed(1));
}

export function snapPointToAngle(
  origin: [number, number],
  cursor: [number, number],
  stepDeg = 15
): [number, number] {
  const dx = cursor[0] - origin[0];
  const dy = cursor[1] - origin[1];
  const dist = Math.hypot(dx, dy);
  if (dist < 1) return cursor;
  const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  const snappedDeg = Math.round(rawDeg / stepDeg) * stepDeg;
  const rad = (snappedDeg * Math.PI) / 180;
  return [origin[0] + Math.cos(rad) * dist, origin[1] + Math.sin(rad) * dist];
}

export function getLineDashPattern(lineStyle?: LineStyle, strokeSize = 2): number[] {
  const s = Math.max(1.5, strokeSize);
  switch (lineStyle) {
    case 'dashed':
      return [s * 4, s * 2.5];
    case 'dotted':
      return [s * 1.1, s * 2.2];
    case 'dash-dot':
      return [s * 4.5, s * 2, s * 1.1, s * 2];
    case 'solid':
    default:
      return [];
  }
}

export interface BoundingBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  height: number;
}

export function getPointsBounds(points: [number, number, number?][]): BoundingBox {
  if (points.length === 0) {
    return { minX: 0, minY: 0, maxX: 0, maxY: 0, width: 0, height: 0 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, height: maxY - minY };
}

export function getObjectBounds(obj: BoardObject): BoundingBox {
  if (obj.points && obj.points.length > 0 && [
    'freehand',
    'calligraphy',
    'highlighter',
    'line',
    'arrow',
    'polygon',
    'underline',
    'strikethrough',
    'measurement_length',
    'measurement_polylength',
    'measurement_area',
    'signature',
  ].includes(obj.type)) {
    const b = getPointsBounds(obj.points);
    const pad = Math.max(6, (obj.style?.size || 2) * 1.5);
    return {
      minX: b.minX - pad,
      minY: b.minY - pad,
      maxX: b.maxX + pad,
      maxY: b.maxY + pad,
      width: Math.max(12, b.width + pad * 2),
      height: Math.max(12, b.height + pad * 2),
    };
  }
  return {
    minX: obj.x,
    minY: obj.y,
    maxX: obj.x + obj.width,
    maxY: obj.y + obj.height,
    width: obj.width,
    height: obj.height,
  };
}

export function isPointInsideObject(px: number, py: number, obj: BoardObject, tolerance = 8): boolean {
  const b = getObjectBounds(obj);
  return (
    px >= b.minX - tolerance &&
    px <= b.maxX + tolerance &&
    py >= b.minY - tolerance &&
    py <= b.maxY + tolerance
  );
}

export function isPointInPolygon(px: number, py: number, polygon: [number, number, number?][]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i][0];
    const yi = polygon[i][1];
    const xj = polygon[j][0];
    const yj = polygon[j][1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/**
 * Ramer-Douglas-Peucker polyline simplification for Ink-to-Shape polygon detection.
 */
export function simplifyPolyline(
  points: [number, number, number?][],
  epsilon: number
): [number, number][] {
  if (points.length <= 2) {
    return points.map(([x, y]) => [x, y]);
  }
  const first = points[0];
  const last = points[points.length - 1];
  let maxDist = 0;
  let index = 0;

  const dx = last[0] - first[0];
  const dy = last[1] - first[1];
  const lineLen = Math.hypot(dx, dy);

  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dist =
      lineLen === 0
        ? Math.hypot(p[0] - first[0], p[1] - first[1])
        : Math.abs(dy * p[0] - dx * p[1] + last[0] * first[1] - last[1] * first[0]) / lineLen;
    if (dist > maxDist) {
      maxDist = dist;
      index = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPolyline(points.slice(0, index + 1), epsilon);
    const right = simplifyPolyline(points.slice(index), epsilon);
    return [...left.slice(0, -1), ...right];
  }
  return [
    [first[0], first[1]],
    [last[0], last[1]],
  ];
}

export interface RecognizedShape {
  kind: 'freehand' | 'line' | 'ellipse' | 'rect' | 'polygon';
  x: number;
  y: number;
  width: number;
  height: number;
  points?: [number, number][];
}

/**
 * Ink-to-Shape Pro geometric classifier:
 * Recognizes straight lines, circles/ellipses, triangles, and rectangles from rough freehand strokes.
 */
export function recognizeInkShape(points: [number, number, number?][]): RecognizedShape {
  if (points.length < 5) {
    const b = getPointsBounds(points);
    return { kind: 'freehand', x: b.minX, y: b.minY, width: b.width, height: b.height };
  }

  const bounds = getPointsBounds(points);
  const diag = Math.hypot(bounds.width, bounds.height);
  if (diag < 18) {
    return { kind: 'freehand', x: bounds.minX, y: bounds.minY, width: bounds.width, height: bounds.height };
  }

  const pathLen = computePolylineLengthPx(points);
  const start = points[0];
  const end = points[points.length - 1];
  const endToEnd = distanceBetween(start, end);

  // 1. Straight line check: path length closely matches direct endpoint distance
  if (endToEnd > diag * 0.75 && pathLen / Math.max(1, endToEnd) < 1.14) {
    let endX = end[0];
    let endY = end[1];
    // Gently level nearly horizontal or vertical lines (within 4 deg)
    const rawAngle = (Math.atan2(endY - start[1], endX - start[0]) * 180) / Math.PI;
    const cardinalSnapped = snapAngle(rawAngle, 4);
    if (cardinalSnapped !== Number((((rawAngle + 180) % 360 + 360) % 360 - 180).toFixed(1)) && cardinalSnapped % 45 === 0) {
      const rad = (cardinalSnapped * Math.PI) / 180;
      endX = start[0] + Math.cos(rad) * endToEnd;
      endY = start[1] + Math.sin(rad) * endToEnd;
    }
    return {
      kind: 'line',
      x: Math.min(start[0], endX),
      y: Math.min(start[1], endY),
      width: Math.abs(endX - start[0]),
      height: Math.abs(endY - start[1]),
      points: [
        [start[0], start[1]],
        [endX, endY],
      ],
    };
  }

  // 2. Closed shape check (start and end within 38% of diagonal)
  const isClosed = endToEnd < diag * 0.38;
  if (isClosed && bounds.width > 16 && bounds.height > 16) {
    const cx = bounds.minX + bounds.width / 2;
    const cy = bounds.minY + bounds.height / 2;
    const rx = bounds.width / 2;
    const ry = bounds.height / 2;

    // Check ellipse radial consistency: normalized distance from center should be ~1.0
    let sumErr = 0;
    for (const [px, py] of points) {
      const nx = (px - cx) / rx;
      const ny = (py - cy) / ry;
      const r = Math.hypot(nx, ny);
      sumErr += Math.abs(r - 1);
    }
    const avgRadialError = sumErr / points.length;

    // Simplify polygon corners
    const simplified = simplifyPolyline(points, diag * 0.085);
    // Remove closing vertex if close to first
    const vertices =
      simplified.length > 2 && distanceBetween(simplified[0], simplified[simplified.length - 1]) < diag * 0.25
        ? simplified.slice(0, -1)
        : simplified;

    if (vertices.length === 3) {
      return {
        kind: 'polygon',
        x: bounds.minX,
        y: bounds.minY,
        width: bounds.width,
        height: bounds.height,
        points: vertices,
      };
    }

    // Compare rectangle vs ellipse fit
    let rectEdgeErr = 0;
    for (const [px, py] of points) {
      const dLeft = Math.abs(px - bounds.minX);
      const dRight = Math.abs(px - bounds.maxX);
      const dTop = Math.abs(py - bounds.minY);
      const dBottom = Math.abs(py - bounds.maxY);
      rectEdgeErr += Math.min(dLeft, dRight, dTop, dBottom) / diag;
    }
    const avgRectError = rectEdgeErr / points.length;

    const aspectDiff = Math.abs(bounds.width - bounds.height) / Math.max(bounds.width, bounds.height);

    if (avgRectError < 0.068 && vertices.length >= 4 && vertices.length <= 5 && avgRectError < avgRadialError * 0.55) {
      const isNearSquare = aspectDiff < 0.14;
      const w = isNearSquare ? (bounds.width + bounds.height) / 2 : bounds.width;
      const h = isNearSquare ? w : bounds.height;
      return {
        kind: 'rect',
        x: cx - w / 2,
        y: cy - h / 2,
        width: w,
        height: h,
      };
    }

    if (avgRadialError < 0.21) {
      const isNearCircle = aspectDiff < 0.14;
      const w = isNearCircle ? (bounds.width + bounds.height) / 2 : bounds.width;
      const h = isNearCircle ? w : bounds.height;
      return {
        kind: 'ellipse',
        x: cx - w / 2,
        y: cy - h / 2,
        width: w,
        height: h,
      };
    }

    if (vertices.length === 4) {
      const isNearSquare = aspectDiff < 0.14;
      const w = isNearSquare ? (bounds.width + bounds.height) / 2 : bounds.width;
      const h = isNearSquare ? w : bounds.height;
      return {
        kind: 'rect',
        x: cx - w / 2,
        y: cy - h / 2,
        width: w,
        height: h,
      };
    }
  }

  return { kind: 'freehand', x: bounds.minX, y: bounds.minY, width: bounds.width, height: bounds.height };
}

/**
 * Converts a freehand BoardObject into its recognized geometric BoardObject, or returns null
 * if the stroke does not match a clean geometric shape.
 */
export function buildSnappedShapeFromFreehand(draft: BoardObject): BoardObject | null {
  if (draft.type !== 'freehand' || !draft.points || draft.points.length < 6) {
    return null;
  }
  const recognized = recognizeInkShape(draft.points);
  if (recognized.kind === 'line' && recognized.points) {
    return {
      ...draft,
      type: 'line',
      x: recognized.x,
      y: recognized.y,
      width: recognized.width,
      height: recognized.height,
      points: recognized.points,
      tags: ['ink-to-shape', 'line'],
      label: 'Snapped Line',
    };
  }
  if (recognized.kind === 'ellipse') {
    const isCircle = Math.abs(recognized.width - recognized.height) < 2;
    return {
      ...draft,
      type: 'ellipse',
      x: recognized.x,
      y: recognized.y,
      width: recognized.width,
      height: recognized.height,
      points: undefined,
      tags: ['ink-to-shape', 'ellipse'],
      label: isCircle ? 'Snapped Circle' : 'Snapped Ellipse',
    };
  }
  if (recognized.kind === 'rect') {
    const isSquare = Math.abs(recognized.width - recognized.height) < 2;
    return {
      ...draft,
      type: 'rect',
      x: recognized.x,
      y: recognized.y,
      width: recognized.width,
      height: recognized.height,
      points: undefined,
      tags: ['ink-to-shape', 'rect'],
      label: isSquare ? 'Snapped Square' : 'Snapped Rectangle',
    };
  }
  if (recognized.kind === 'polygon' && recognized.points) {
    return {
      ...draft,
      type: 'polygon',
      x: recognized.x,
      y: recognized.y,
      width: recognized.width,
      height: recognized.height,
      points: recognized.points,
      tags: ['ink-to-shape', 'polygon'],
      label: 'Snapped Triangle',
    };
  }
  return null;
}

/**
 * Dynamically resizes a snapped Ink-to-Shape object while the user holds and drags the pointer.
 * - For lines: keeps the start endpoint anchored and moves the end endpoint with the pointer
 *   (increasing/decreasing length & rotating smoothly, with subtle cardinal/45° snapping).
 * - For closed shapes (ellipse, rect, polygon): scales uniformly around the shape's center
 *   based on pointer distance relative to the hold anchor (dragging outward increases size,
 *   dragging inward decreases size with zero jump at the snap point).
 */
export function resizeSnappedShapeFromPointer(
  baseShape: BoardObject,
  anchorWorld: { x: number; y: number },
  pointerWorld: { x: number; y: number },
  options?: { shiftKey?: boolean }
): { object: BoardObject; scalePercent: number } {
  if (baseShape.type === 'line' && baseShape.points && baseShape.points.length >= 2) {
    const p1: [number, number] = [baseShape.points[0][0], baseShape.points[0][1]];
    const origP2: [number, number] = [baseShape.points[1][0], baseShape.points[1][1]];
    const origLen = Math.max(1, Math.hypot(origP2[0] - p1[0], origP2[1] - p1[1]));

    let endPt: [number, number] = [pointerWorld.x, pointerWorld.y];
    const dx = endPt[0] - p1[0];
    const dy = endPt[1] - p1[1];
    const rawDist = Math.hypot(dx, dy);

    if (rawDist < 16) {
      // Keep minimum line length along current or original direction
      const dirX = rawDist > 0.001 ? dx / rawDist : (origP2[0] - p1[0]) / origLen;
      const dirY = rawDist > 0.001 ? dy / rawDist : (origP2[1] - p1[1]) / origLen;
      endPt = [p1[0] + dirX * 16, p1[1] + dirY * 16];
    } else if (options?.shiftKey) {
      endPt = snapPointToAngle(p1, endPt, 15);
    } else {
      // Gentle magnetic snap within 4° of 0°/45°/90°/135°/180°
      const rawDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
      const snappedDeg = snapAngle(rawDeg, 4);
      const normRaw = Number((((rawDeg + 180) % 360 + 360) % 360 - 180).toFixed(1));
      if (snappedDeg !== normRaw && snappedDeg % 45 === 0) {
        const rad = (snappedDeg * Math.PI) / 180;
        endPt = [p1[0] + Math.cos(rad) * rawDist, p1[1] + Math.sin(rad) * rawDist];
      }
    }

    const newLen = Math.hypot(endPt[0] - p1[0], endPt[1] - p1[1]);
    return {
      object: {
        ...baseShape,
        x: Math.min(p1[0], endPt[0]),
        y: Math.min(p1[1], endPt[1]),
        width: Math.abs(endPt[0] - p1[0]),
        height: Math.abs(endPt[1] - p1[1]),
        points: [p1, endPt],
      },
      scalePercent: Math.round((newLen / origLen) * 100),
    };
  }

  const cx = baseShape.x + baseShape.width / 2;
  const cy = baseShape.y + baseShape.height / 2;
  const baseDist = Math.max(16, Math.hypot(anchorWorld.x - cx, anchorWorld.y - cy));
  const currDist = Math.hypot(pointerWorld.x - cx, pointerWorld.y - cy);

  const maxDim = Math.max(baseShape.width, baseShape.height, 1);
  const minScale = Math.max(0.15, 24 / maxDim);
  const maxScale = 6;
  const scale = Math.max(minScale, Math.min(maxScale, currDist / baseDist));

  if (baseShape.type === 'polygon' && baseShape.points && baseShape.points.length >= 3) {
    const scaledPts: [number, number][] = baseShape.points.map(([vx, vy]) => [
      cx + (vx - cx) * scale,
      cy + (vy - cy) * scale,
    ]);
    const b = getPointsBounds(scaledPts);
    return {
      object: {
        ...baseShape,
        x: b.minX,
        y: b.minY,
        width: b.width,
        height: b.height,
        points: scaledPts,
      },
      scalePercent: Math.round(scale * 100),
    };
  }

  const nextW = baseShape.width * scale;
  const nextH = baseShape.height * scale;
  return {
    object: {
      ...baseShape,
      x: cx - nextW / 2,
      y: cy - nextH / 2,
      width: nextW,
      height: nextH,
    },
    scalePercent: Math.round(scale * 100),
  };
}

export function recalcMeasurementObject(obj: BoardObject, scale: PageScale): BoardObject {
  if (!obj.points || obj.points.length < 2) return obj;
  if (obj.type === 'measurement_length' || obj.type === 'measurement_polylength') {
    const val = computePolylineLengthReal(obj.points, scale);
    const angle =
      obj.points.length === 2 ? computeLineAngleDeg(obj.points[0], obj.points[1]) : undefined;
    return {
      ...obj,
      computedValue: val,
      computedFormatted: formatLength(val, scale.unit),
      computedAngleDeg: angle,
    };
  }
  if (obj.type === 'measurement_area' && obj.points.length >= 3) {
    const val = computePolygonAreaReal(obj.points, scale);
    return {
      ...obj,
      computedValue: val,
      computedFormatted: formatArea(val, scale.unit),
    };
  }
  return obj;
}

export function exportAnnotationsToCSV(
  pages: { title: string; scale: PageScale; objects: BoardObject[] }[]
): string {
  const headers = ['Page', 'ID', 'Type', 'Label / Content', 'Measurement', 'Angle', 'Scale', 'Tags', 'Author', 'Timestamp'];
  const escape = (val: string | number | undefined) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const rows: string[] = [headers.join(',')];
  for (const page of pages) {
    for (const obj of page.objects) {
      const content = obj.label || obj.text || obj.latex || obj.url || '';
      rows.push(
        [
          page.title,
          obj.id,
          obj.type,
          content,
          obj.computedFormatted || '',
          obj.computedAngleDeg !== undefined ? `${obj.computedAngleDeg}°` : '',
          `${page.scale.preset} (${page.scale.pixelsPerUnit}px/${page.scale.unit})`,
          obj.tags.join('; '),
          obj.author || 'Instructor',
          new Date(obj.createdAt).toISOString(),
        ]
          .map(escape)
          .join(',')
      );
    }
  }
  return rows.join('\n');
}

export function exportAnnotationsToTXT(
  docTitle: string,
  pages: { title: string; scale: PageScale; objects: BoardObject[] }[]
): string {
  const lines: string[] = [
    `SlateBoard Annotation & Takeoff Report`,
    `Document: ${docTitle}`,
    `Exported: ${new Date().toLocaleString()}`,
    `============================================================`,
    '',
  ];

  for (const page of pages) {
    lines.push(`Page: ${page.title} [Scale: ${page.scale.preset}, ${page.scale.pixelsPerUnit} px/${page.scale.unit}]`);
    lines.push(`------------------------------------------------------------`);
    if (page.objects.length === 0) {
      lines.push('  (No annotations on this page)');
    } else {
      let totalLen = 0;
      let totalArea = 0;
      for (const obj of page.objects) {
        const desc = obj.label || obj.text || obj.latex || obj.url || obj.type;
        const meas = obj.computedFormatted ? ` — ${obj.computedFormatted}` : '';
        const tags = obj.tags.length ? ` [${obj.tags.join(', ')}]` : '';
        lines.push(`  • (${obj.type}) ${desc}${meas}${tags}`);
        if ((obj.type === 'measurement_length' || obj.type === 'measurement_polylength') && obj.computedValue) {
          totalLen += obj.computedValue;
        }
        if (obj.type === 'measurement_area' && obj.computedValue) {
          totalArea += obj.computedValue;
        }
      }
      if (totalLen > 0) lines.push(`  Total Linear Takeoff: ${formatLength(totalLen, page.scale.unit)}`);
      if (totalArea > 0) lines.push(`  Total Area Takeoff: ${formatArea(totalArea, page.scale.unit)}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}
