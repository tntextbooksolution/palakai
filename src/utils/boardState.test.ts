import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addObjectIdempotent,
  applySyncEvent,
  createInitialHistory,
  createPageFromTemplate,
  createStarterDocument,
  duplicatePage,
  pushHistory,
  recalibratePageScale,
  redoHistory,
  reorderPages,
  undoHistory,
} from './boardState';

test('undo and redo restore exact document states', () => {
  const doc = createStarterDocument();
  let stack = createInitialHistory(doc);
  const pageId = doc.pages[0].id;
  const initialCount = doc.pages[0].objects.length;

  const added = addObjectIdempotent(stack.present, pageId, {
    id: 'test_stroke_1',
    type: 'freehand',
    layer: 10,
    x: 10,
    y: 10,
    width: 50,
    height: 20,
    rotation: 0,
    createdAt: Date.now(),
    style: { color: '#2563eb', size: 4, opacity: 1 },
    tags: [],
    points: [
      [10, 10],
      [60, 30],
    ],
  });

  stack = pushHistory(stack, added);
  assert.equal(stack.present.pages[0].objects.length, initialCount + 1);

  stack = undoHistory(stack);
  assert.equal(stack.present.pages[0].objects.length, initialCount);

  stack = redoHistory(stack);
  assert.equal(stack.present.pages[0].objects.length, initialCount + 1);
});

test('idempotent WebSocket event handler ignores duplicate object creation', () => {
  const doc = createStarterDocument();
  const pageId = doc.pages[0].id;
  const event = {
    type: 'object:created' as const,
    pageId,
    object: {
      id: 'sync_obj_99',
      type: 'sticky' as const,
      layer: 8,
      x: 100,
      y: 100,
      width: 180,
      height: 120,
      rotation: 0,
      createdAt: Date.now(),
      style: { color: '#0f172a', fillColor: '#fef9c3', size: 1, opacity: 1 },
      tags: ['sync'],
      text: 'Hello room',
    },
  };

  const once = applySyncEvent(doc, event);
  const twice = applySyncEvent(once, event);
  assert.equal(once.pages[0].objects.length, doc.pages[0].objects.length + 1);
  assert.equal(twice.pages[0].objects.length, once.pages[0].objects.length);
});

test('recalibrating page scale automatically updates existing measurements', () => {
  const doc = createStarterDocument();
  const pageId = doc.pages[0].id;
  const updated = recalibratePageScale(doc, pageId, {
    pixelsPerUnit: 85,
    unit: 'm',
    preset: 'Custom',
  });
  const meas = updated.pages[0].objects.find((o) => o.id === 'starter_meas_span');
  assert.equal(meas?.computedFormatted, '4.00 m');
});

test('document builder page operations work cleanly', () => {
  const doc = createStarterDocument();
  const cornell = createPageFromTemplate('cornell', 3);
  assert.equal(cornell.background, 'ruled');
  assert.ok(cornell.objects.length >= 4);

  const duped = duplicatePage(doc, doc.pages[0].id);
  assert.equal(duped.pages.length, 3);

  const reordered = reorderPages(duped, 0, 2);
  assert.equal(reordered.pages[2].id, doc.pages[0].id);
});
