import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSnappedShapeFromFreehand,
  calibrateScaleFromTwoPoints,
  computeCursorZoomViewport,
  computePinchZoomViewport,
  computePolygonAreaReal,
  computePolylineLengthReal,
  exportAnnotationsToCSV,
  exportAnnotationsToTXT,
  recognizeInkShape,
  resizeSnappedShapeFromPointer,
  screenToWorld,
  snapAngle,
  worldToScreen,
} from './geometryEngine';
import { createStarterDocument } from './boardState';
import { BoardObject } from '../types/whiteboard';

test('screenToWorld and worldToScreen are exact inverses', () => {
  const viewport = { x: 120, y: -45, zoom: 1.5 };
  const world = screenToWorld(420, 255, viewport);
  assert.equal(world.x, 200);
  assert.equal(world.y, 200);
  const back = worldToScreen(world.x, world.y, viewport);
  assert.equal(back.x, 420);
  assert.equal(back.y, 255);
});

test('calibrates scale from two points and computes length & area takeoffs', () => {
  const scale = calibrateScaleFromTwoPoints([0, 0], [200, 0], 4, 'm');
  assert.equal(scale.pixelsPerUnit, 50);
  assert.equal(scale.unit, 'm');

  const len = computePolylineLengthReal(
    [
      [0, 0],
      [150, 0],
      [150, 200],
    ],
    scale
  );
  assert.equal(len, 7); // 3m + 4m

  const area = computePolygonAreaReal(
    [
      [0, 0],
      [200, 0],
      [200, 100],
      [0, 100],
    ],
    scale
  );
  assert.equal(area, 8); // 4m * 2m = 8 m²
});

test('snaps angles to standard geometry intervals', () => {
  assert.equal(snapAngle(43.2), 45);
  assert.equal(snapAngle(88.5), 90);
  assert.equal(snapAngle(22.5), 22.5);
});

test('Ink-to-Shape recognizes straight lines, circles, and triangles', () => {
  const linePts: [number, number][] = Array.from({ length: 12 }, (_, i) => [i * 20, 10 + (i % 2)]);
  assert.equal(recognizeInkShape(linePts).kind, 'line');

  const circlePts: [number, number][] = Array.from({ length: 36 }, (_, i) => {
    const a = (i / 35) * Math.PI * 2;
    return [200 + Math.cos(a) * 80, 200 + Math.sin(a) * 80];
  });
  assert.equal(recognizeInkShape(circlePts).kind, 'ellipse');

  const triPts: [number, number][] = [
    [100, 300],
    [150, 200],
    [200, 100],
    [250, 200],
    [300, 300],
    [200, 300],
    [104, 298],
  ];
  assert.equal(recognizeInkShape(triPts).kind, 'polygon');
});

test('buildSnappedShapeFromFreehand and resizeSnappedShapeFromPointer scale shapes smoothly while holding', () => {
  const baseDraft: BoardObject = {
    id: 'draft_1',
    type: 'freehand',
    layer: 0,
    x: 120,
    y: 120,
    width: 160,
    height: 160,
    rotation: 0,
    createdAt: 1,
    style: { color: '#2563eb', size: 3, opacity: 1 },
    tags: ['freehand'],
    points: Array.from({ length: 36 }, (_, i) => {
      const a = (i / 35) * Math.PI * 2;
      return [200 + Math.cos(a) * 80, 200 + Math.sin(a) * 80, 0.5];
    }),
  };

  const snappedCircle = buildSnappedShapeFromFreehand(baseDraft);
  assert.ok(snappedCircle);
  assert.equal(snappedCircle.type, 'ellipse');
  assert.equal(snappedCircle.label, 'Snapped Circle');

  // Anchor right at the perimeter (280, 200) -> distance 80 from center (200, 200)
  const anchor = { x: 280, y: 200 };
  // Drag outward to distance 160 -> 200% size around same center
  const grown = resizeSnappedShapeFromPointer(snappedCircle, anchor, { x: 360, y: 200 });
  assert.equal(grown.scalePercent, 200);
  assert.ok(Math.abs(grown.object.width - snappedCircle.width * 2) < 1);
  assert.ok(Math.abs(grown.object.x + grown.object.width / 2 - 200) < 1);

  // Drag inward to distance 40 -> 50% size around same center
  const shrunk = resizeSnappedShapeFromPointer(snappedCircle, anchor, { x: 240, y: 200 });
  assert.equal(shrunk.scalePercent, 50);
  assert.ok(Math.abs(shrunk.object.width - snappedCircle.width * 0.5) < 1);

  // Line resize extends/shrinks endpoint from p1
  const lineDraft: BoardObject = {
    ...baseDraft,
    points: Array.from({ length: 12 }, (_, i) => [100 + i * 10, 200, 0.5]),
  };
  const snappedLine = buildSnappedShapeFromFreehand(lineDraft);
  assert.ok(snappedLine);
  assert.equal(snappedLine.type, 'line');
  const extendedLine = resizeSnappedShapeFromPointer(snappedLine, { x: 210, y: 200 }, { x: 320, y: 200 });
  assert.equal(extendedLine.scalePercent, 200);
  assert.equal(extendedLine.object.width, 220);

  const shortenedLine = resizeSnappedShapeFromPointer(snappedLine, { x: 210, y: 200 }, { x: 155, y: 200 });
  assert.equal(shortenedLine.scalePercent, 50);
  assert.equal(shortenedLine.object.width, 55);

  // Polygon (triangle) scales cleanly around center
  const triDraft: BoardObject = {
    ...baseDraft,
    points: [
      [100, 300, 0.5],
      [150, 200, 0.5],
      [200, 100, 0.5],
      [250, 200, 0.5],
      [300, 300, 0.5],
      [200, 300, 0.5],
      [104, 298, 0.5],
    ],
  };
  const snappedTri = buildSnappedShapeFromFreehand(triDraft);
  assert.ok(snappedTri);
  assert.equal(snappedTri.type, 'polygon');
  const triCx = snappedTri.x + snappedTri.width / 2;
  const triCy = snappedTri.y + snappedTri.height / 2;
  const triGrown = resizeSnappedShapeFromPointer(
    snappedTri,
    { x: triCx + 50, y: triCy },
    { x: triCx + 100, y: triCy }
  );
  assert.equal(triGrown.scalePercent, 200);
  assert.ok(Math.abs(triGrown.object.width - snappedTri.width * 2) < 1);
});

test('exports annotations and takeoffs to CSV and TXT', () => {
  const doc = createStarterDocument();
  const csv = exportAnnotationsToCSV(doc.pages);
  assert.ok(csv.includes('Beam Clear Span'));
  assert.ok(csv.includes('8.00 cm'));

  const txt = exportAnnotationsToTXT(doc.title, doc.pages);
  assert.ok(txt.includes('Total Linear Takeoff: 8.00 cm'));
});

test('computePinchZoomViewport zooms in/out around midpoint and pans smoothly', () => {
  const initVp = { x: 100, y: 50, zoom: 1 };
  const p1 = { x: 200, y: 200 };
  const p2 = { x: 400, y: 200 }; // distance = 200, midpoint = (300, 200) -> world (200, 150)

  // Spread fingers to 2x distance around same midpoint -> zoom becomes 2.0
  const zoomedIn = computePinchZoomViewport(initVp, p1, p2, { x: 100, y: 200 }, { x: 500, y: 200 });
  assert.equal(zoomedIn.zoom, 2);
  const anchoredWorld = screenToWorld(300, 200, zoomedIn);
  assert.equal(anchoredWorld.x, 200);
  assert.equal(anchoredWorld.y, 150);

  // Pinch fingers together to 0.5x distance while panning midpoint +40px right, +20px down
  const zoomedOutAndPan = computePinchZoomViewport(initVp, p1, p2, { x: 290, y: 220 }, { x: 390, y: 220 });
  assert.equal(zoomedOutAndPan.zoom, 0.5);
  const pannedWorld = screenToWorld(340, 220, zoomedOutAndPan);
  assert.equal(pannedWorld.x, 200);
  assert.equal(pannedWorld.y, 150);

  // Respects clamp bounds [0.25, 4]
  const clampedMax = computePinchZoomViewport(initVp, p1, p2, { x: 0, y: 200 }, { x: 2000, y: 200 });
  assert.equal(clampedMax.zoom, 4);
  const clampedMin = computePinchZoomViewport(initVp, p1, p2, { x: 295, y: 200 }, { x: 305, y: 200 });
  assert.equal(clampedMin.zoom, 0.25);
});

test('computeCursorZoomViewport preserves world point under cursor', () => {
  const vp = { x: 60, y: 40, zoom: 1 };
  const before = screenToWorld(360, 240, vp);
  const next = computeCursorZoomViewport(vp, 360, 240, 1.5);
  assert.equal(next.zoom, 1.5);
  const after = screenToWorld(360, 240, next);
  assert.ok(Math.abs(after.x - before.x) < 1e-6);
  assert.ok(Math.abs(after.y - before.y) < 1e-6);
});
