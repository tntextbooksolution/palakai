import { Point, WhiteboardElement } from '../types';

// Convert screen coordinates to canvas (infinite board) coordinates
export function screenToCanvas(
  screenX: number,
  screenY: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): Point {
  return {
    x: (screenX - offsetX) / zoom,
    y: (screenY - offsetY) / zoom,
  };
}

// Convert canvas coordinates to screen coordinates
export function canvasToScreen(
  canvasX: number,
  canvasY: number,
  zoom: number,
  offsetX: number,
  offsetY: number
): Point {
  return {
    x: canvasX * zoom + offsetX,
    y: canvasY * zoom + offsetY,
  };
}

// Distance between two points
export function distance(p1: Point, p2: Point): number {
  return Math.hypot(p2.x - p1.x, p2.y - p1.y);
}

// Distance from point P to line segment AB
export function pointToSegmentDistance(p: Point, a: Point, b: Point): number {
  const l2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (l2 === 0) return distance(p, a);

  // Projection t
  let t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / l2;
  t = Math.max(0, Math.min(1, t));

  const projection = {
    x: a.x + t * (b.x - a.x),
    y: a.y + t * (b.y - a.y),
  };

  return distance(p, projection);
}

// Rotate a point around an origin
export function rotatePoint(p: Point, origin: Point, angle: number): Point {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;

  return {
    x: origin.x + dx * cos - dy * sin,
    y: origin.y + dx * sin + dy * cos,
  };
}

// Get center of an element
export function getElementCenter(el: WhiteboardElement): Point {
  return {
    x: el.x + el.width / 2,
    y: el.y + el.height / 2,
  };
}

// Is point inside triangle
function isPointInTriangle(p: Point, a: Point, b: Point, c: Point): boolean {
  const area = 0.5 * (-b.y * c.x + a.y * (-b.x + c.x) + a.x * (b.y - c.y) + b.x * c.y);
  const s = 1 / (2 * area) * (a.y * c.x - a.x * c.y + (c.y - a.y) * p.x + (a.x - c.x) * p.y);
  const t = 1 / (2 * area) * (a.x * b.y - a.y * b.x + (a.y - b.y) * p.x + (b.x - a.x) * p.y);
  return s > 0 && t > 0 && 1 - s - t > 0;
}

// Check if point hits whiteboard element
export function isPointHittingElement(
  point: Point,
  el: WhiteboardElement,
  threshold: number = 8
): boolean {
  const center = getElementCenter(el);

  // Un-rotate the clicked point relative to the element's center to check hits in local axis-aligned system
  const localPoint = rotatePoint(point, center, -el.rotation);

  const left = el.x;
  const right = el.x + el.width;
  const top = el.y;
  const bottom = el.y + el.height;

  switch (el.type) {
    case 'rectangle':
    case 'sticky': {
      // Allow selection by clicking the borders, or inside if filled
      const isInside =
        localPoint.x >= left &&
        localPoint.x <= right &&
        localPoint.y >= top &&
        localPoint.y <= bottom;

      if (el.style.fillStyle !== 'none' && isInside) {
        return true;
      }

      // Border hit check
      const distToLeft = Math.abs(localPoint.x - left);
      const distToRight = Math.abs(localPoint.x - right);
      const distToTop = Math.abs(localPoint.y - top);
      const distToBottom = Math.abs(localPoint.y - bottom);

      const hitBorder =
        localPoint.y >= top - threshold &&
        localPoint.y <= bottom + threshold &&
        (distToLeft <= threshold || distToRight <= threshold);

      const hitTopBottom =
        localPoint.x >= left - threshold &&
        localPoint.x <= right + threshold &&
        (distToTop <= threshold || distToBottom <= threshold);

      return hitBorder || hitTopBottom || isInside;
    }

    case 'circle': {
      const rx = el.width / 2;
      const ry = el.height / 2;
      if (rx <= 0 || ry <= 0) return false;

      // Normal ellipse equation: (x/rx)^2 + (y/ry)^2 <= 1
      const dx = localPoint.x - center.x;
      const dy = localPoint.y - center.y;
      const value = (dx / rx) ** 2 + (dy / ry) ** 2;

      if (el.style.fillStyle !== 'none' && value <= 1.0) {
        return true;
      }

      // Hit border check
      const thresholdRatio = threshold / Math.min(rx, ry);
      return Math.abs(value - 1.0) <= thresholdRatio || value <= 1.0;
    }

    case 'diamond': {
      const rx = el.width / 2;
      const ry = el.height / 2;
      if (rx <= 0 || ry <= 0) return false;

      const dx = Math.abs(localPoint.x - center.x);
      const dy = Math.abs(localPoint.y - center.y);
      const value = dx / rx + dy / ry;

      if (el.style.fillStyle !== 'none' && value <= 1.0) {
        return true;
      }

      // Hit border check
      return Math.abs(value - 1.0) <= 0.15 || value <= 1.0;
    }

    case 'triangle': {
      const p1 = { x: center.x, y: top };
      const p2 = { x: left, y: bottom };
      const p3 = { x: right, y: bottom };

      const inside = isPointInTriangle(localPoint, p1, p2, p3);
      if (el.style.fillStyle !== 'none' && inside) {
        return true;
      }

      // Edge hits
      const d1 = pointToSegmentDistance(localPoint, p1, p2);
      const d2 = pointToSegmentDistance(localPoint, p2, p3);
      const d3 = pointToSegmentDistance(localPoint, p3, p1);

      return d1 <= threshold || d2 <= threshold || d3 <= threshold || inside;
    }

    case 'line':
    case 'arrow': {
      const start = { x: el.x, y: el.y };
      const end = { x: el.x + el.width, y: el.y + el.height };

      // We do not un-rotate for line/arrow because their bounding box naturally represents start/end in global coordinates
      return pointToSegmentDistance(point, start, end) <= threshold;
    }

    case 'text': {
      // Text hits if clicked inside the text bounding box (and we add a padding)
      return (
        localPoint.x >= left - threshold &&
        localPoint.x <= right + threshold &&
        localPoint.y >= top - threshold &&
        localPoint.y <= bottom + threshold
      );
    }

    case 'pen':
    case 'pencil':
    case 'highlighter': {
      if (!el.points || el.points.length === 0) return false;

      // Un-rotate the point back into standard space since paths are defined in global canvas space.
      // But path drawing doesn't rotate individual elements usually, so we can check points in global space.
      for (let i = 0; i < el.points.length - 1; i++) {
        const p1 = el.points[i];
        const p2 = el.points[i + 1];
        if (pointToSegmentDistance(point, p1, p2) <= (el.style.strokeWidth / 2) + threshold) {
          return true;
        }
      }
      return false;
    }

    default:
      return false;
  }
}

// Generate Arrow heads path
export function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  size: number
) {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(
    to.x - size * Math.cos(angle - Math.PI / 6),
    to.y - size * Math.sin(angle - Math.PI / 6)
  );
  ctx.lineTo(
    to.x - size * Math.cos(angle + Math.PI / 6),
    to.y - size * Math.sin(angle + Math.PI / 6)
  );
  ctx.closePath();
  ctx.fill();
}

// Snapping to grid helper
export function snap(val: number, gridSize: number, enabled: boolean): number {
  if (!enabled) return val;
  return Math.round(val / gridSize) * gridSize;
}

// Get resizing cursor type based on rotation and handle position
export function getResizeCursor(
  handle: 'tl' | 'tr' | 'bl' | 'br' | 'ml' | 'mr' | 'mt' | 'mb',
  rotation: number
): string {
  // Map angle to cursors
  const deg = (rotation * 180) / Math.PI;
  const normalized = (deg + 360) % 360;

  let cursor = 'nwse-resize';

  if (handle === 'tl' || handle === 'br') {
    if (normalized > 22.5 && normalized <= 67.5) cursor = 'ns-resize';
    else if (normalized > 67.5 && normalized <= 112.5) cursor = 'nesw-resize';
    else if (normalized > 112.5 && normalized <= 157.5) cursor = 'ew-resize';
    else if (normalized > 157.5 && normalized <= 202.5) cursor = 'nwse-resize';
    else if (normalized > 202.5 && normalized <= 247.5) cursor = 'ns-resize';
    else if (normalized > 247.5 && normalized <= 292.5) cursor = 'nesw-resize';
    else if (normalized > 292.5 && normalized <= 337.5) cursor = 'ew-resize';
    else cursor = 'nwse-resize';
  } else if (handle === 'tr' || handle === 'bl') {
    if (normalized > 22.5 && normalized <= 67.5) cursor = 'ew-resize';
    else if (normalized > 67.5 && normalized <= 112.5) cursor = 'nwse-resize';
    else if (normalized > 112.5 && normalized <= 157.5) cursor = 'ns-resize';
    else if (normalized > 157.5 && normalized <= 202.5) cursor = 'nesw-resize';
    else if (normalized > 202.5 && normalized <= 247.5) cursor = 'ew-resize';
    else if (normalized > 247.5 && normalized <= 292.5) cursor = 'nwse-resize';
    else if (normalized > 292.5 && normalized <= 337.5) cursor = 'ns-resize';
    else cursor = 'nesw-resize';
  } else if (handle === 'ml' || handle === 'mr') {
    if (normalized > 22.5 && normalized <= 67.5) cursor = 'nesw-resize';
    else if (normalized > 67.5 && normalized <= 112.5) cursor = 'ns-resize';
    else if (normalized > 112.5 && normalized <= 157.5) cursor = 'nwse-resize';
    else if (normalized > 157.5 && normalized <= 202.5) cursor = 'ew-resize';
    else cursor = 'ew-resize';
  } else if (handle === 'mt' || handle === 'mb') {
    if (normalized > 22.5 && normalized <= 67.5) cursor = 'nwse-resize';
    else if (normalized > 67.5 && normalized <= 112.5) cursor = 'ew-resize';
    else if (normalized > 112.5 && normalized <= 157.5) cursor = 'nesw-resize';
    else if (normalized > 157.5 && normalized <= 202.5) cursor = 'ns-resize';
    else cursor = 'ns-resize';
  }

  return cursor;
}
