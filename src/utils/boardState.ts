import {
  BackgroundPattern,
  BoardObject,
  BoardPage,
  BoardSyncEvent,
  PageScale,
  WhiteboardDocument,
} from '../types/whiteboard';
import { recalcMeasurementObject } from './geometryEngine';

export interface HistoryStack {
  past: WhiteboardDocument[];
  present: WhiteboardDocument;
  future: WhiteboardDocument[];
}

export type PageTemplateId = 'blank' | 'ruled' | 'graph' | 'blueprint' | 'cornell';

export type PageSizePresetId = '16:9-1080p' | '16:9-720p' | 'classic' | 'a4';

export const DEFAULT_PAGE_WIDTH = 1920;
export const DEFAULT_PAGE_HEIGHT = 1080;

export const PAGE_SIZE_PRESETS: {
  id: PageSizePresetId;
  label: string;
  width: number;
  height: number;
}[] = [
  { id: '16:9-1080p', label: '16:9 Full HD (1920×1080)', width: 1920, height: 1080 },
  { id: '16:9-720p', label: '16:9 HD (1280×720)', width: 1280, height: 720 },
  { id: 'classic', label: 'Classic (1200×820)', width: 1200, height: 820 },
  { id: 'a4', label: 'A4 Portrait (794×1123)', width: 794, height: 1123 },
];

export function createId(prefix = 'obj'): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function createPageFromTemplate(
  template: PageTemplateId,
  index: number,
  size: { width: number; height: number } = {
    width: DEFAULT_PAGE_WIDTH,
    height: DEFAULT_PAGE_HEIGHT,
  }
): BoardPage {
  const baseId = createId('page');
  const now = Date.now();
  const pageWidth = Math.max(320, Math.round(size.width));
  const pageHeight = Math.max(240, Math.round(size.height));
  const baseScale: PageScale =
    template === 'blueprint'
      ? { pixelsPerUnit: 42.5, unit: 'cm', preset: '1:50' }
      : { pixelsPerUnit: 37.8, unit: 'cm', preset: '1:1' };

  const backgroundMap: Record<PageTemplateId, BackgroundPattern> = {
    blank: 'blank',
    ruled: 'ruled',
    graph: 'graph',
    blueprint: 'dot',
    cornell: 'ruled',
  };

  const titleMap: Record<PageTemplateId, string> = {
    blank: `Slide ${index}`,
    ruled: `Lecture Notes ${index}`,
    graph: `Coordinate Lab ${index}`,
    blueprint: `Technical Sheet ${index}`,
    cornell: `Cornell Notes ${index}`,
  };

  const objects: BoardObject[] = [];

  if (template === 'cornell') {
    const padX = Math.round(pageWidth * 0.035);
    const cueX = Math.round(pageWidth * 0.22);
    const topY = Math.round(pageHeight * 0.13);
    const sumY = Math.round(pageHeight * 0.84);
    objects.push(
      {
        id: createId('line'),
        type: 'line',
        layer: 1,
        x: cueX,
        y: topY,
        width: 0,
        height: sumY - topY,
        rotation: 0,
        locked: true,
        createdAt: now,
        author: 'Template',
        style: { color: '#94a3b8', size: 2, opacity: 1, lineStyle: 'solid' },
        tags: ['template'],
        label: 'Cue Divider',
        points: [
          [cueX, topY],
          [cueX, sumY],
        ],
      },
      {
        id: createId('line'),
        type: 'line',
        layer: 1,
        x: padX,
        y: sumY,
        width: pageWidth - padX * 2,
        height: 0,
        rotation: 0,
        locked: true,
        createdAt: now,
        author: 'Template',
        style: { color: '#94a3b8', size: 2, opacity: 1, lineStyle: 'solid' },
        tags: ['template'],
        label: 'Summary Divider',
        points: [
          [padX, sumY],
          [pageWidth - padX, sumY],
        ],
      },
      {
        id: createId('text'),
        type: 'text',
        layer: 2,
        x: padX + 16,
        y: Math.round(pageHeight * 0.055),
        width: 520,
        height: 40,
        rotation: 0,
        createdAt: now,
        author: 'Template',
        style: { color: '#0f172a', size: 2, opacity: 1, fontSize: 28 },
        tags: ['template'],
        text: 'Topic / Essential Question',
        label: 'Header',
      },
      {
        id: createId('text'),
        type: 'text',
        layer: 2,
        x: padX + 16,
        y: topY + 16,
        width: 220,
        height: 30,
        rotation: 0,
        createdAt: now,
        author: 'Template',
        style: { color: '#475569', size: 2, opacity: 1, fontSize: 16 },
        tags: ['template'],
        text: 'Cues & Questions',
        label: 'Cues Header',
      },
      {
        id: createId('text'),
        type: 'text',
        layer: 2,
        x: cueX + 24,
        y: topY + 16,
        width: 360,
        height: 30,
        rotation: 0,
        createdAt: now,
        author: 'Template',
        style: { color: '#475569', size: 2, opacity: 1, fontSize: 16 },
        tags: ['template'],
        text: 'Lecture Notes & Diagrams',
        label: 'Notes Header',
      },
      {
        id: createId('text'),
        type: 'text',
        layer: 2,
        x: padX + 16,
        y: sumY + 18,
        width: 360,
        height: 30,
        rotation: 0,
        createdAt: now,
        author: 'Template',
        style: { color: '#475569', size: 2, opacity: 1, fontSize: 16 },
        tags: ['template'],
        text: 'Key Takeaways & Summary',
        label: 'Summary Header',
      }
    );
  } else if (template === 'blueprint') {
    objects.push({
      id: createId('rect'),
      type: 'rect',
      layer: 1,
      x: 40,
      y: 40,
      width: pageWidth - 80,
      height: pageHeight - 80,
      rotation: 0,
      locked: true,
      createdAt: now,
      author: 'Template',
      style: { color: '#334155', size: 2, opacity: 0.7, lineStyle: 'solid' },
      tags: ['blueprint'],
      label: 'Drawing Border',
    });
  }

  return {
    id: baseId,
    title: titleMap[template],
    width: pageWidth,
    height: pageHeight,
    rotation: 0,
    background: backgroundMap[template],
    scale: baseScale,
    objects,
  };
}

/**
 * Deterministic starter lesson document so the whiteboard launches rich,
 * immediately interactive, and domain-authentic.
 */
export function createStarterDocument(): WhiteboardDocument {
  const baseTime = 1763980000000;
  const scale1: PageScale = { pixelsPerUnit: 42.5, unit: 'cm', preset: '1:50' };

  const beamLengthObj = recalcMeasurementObject(
    {
      id: 'starter_meas_span',
      type: 'measurement_length',
      layer: 5,
      x: 1140,
      y: 440,
      width: 340,
      height: 0,
      rotation: 0,
      createdAt: baseTime + 5000,
      author: 'Instructor',
      style: { color: '#0284c7', size: 2.5, opacity: 1, lineStyle: 'dashed' },
      tags: ['takeoff', 'structural'],
      label: 'Beam Clear Span',
      points: [
        [1140, 440],
        [1480, 440],
      ],
    },
    scale1
  );

  const page1: BoardPage = {
    id: 'page_lesson_01',
    title: '01. Parabolic Arch & Deflection',
    width: DEFAULT_PAGE_WIDTH,
    height: DEFAULT_PAGE_HEIGHT,
    rotation: 0,
    background: 'graph',
    scale: scale1,
    objects: [
      {
        id: 'starter_title',
        type: 'text',
        layer: 2,
        x: 96,
        y: 68,
        width: 960,
        height: 54,
        rotation: 0,
        createdAt: baseTime,
        author: 'Instructor',
        style: { color: '#0f172a', size: 2, opacity: 1, fontSize: 38 },
        tags: ['lecture', 'calculus'],
        label: 'Lesson Heading',
        text: 'Unit 4: Parabolic Load & Area Under Curve',
      },
      {
        id: 'starter_highlight_01',
        type: 'highlighter',
        layer: 1,
        x: 94,
        y: 136,
        width: 740,
        height: 28,
        rotation: 0,
        createdAt: baseTime + 1000,
        author: 'Instructor',
        style: { color: '#fde047', size: 26, opacity: 0.52, behindText: true },
        tags: ['review', 'key-formula'],
        label: 'Key Theorem Highlight',
        points: [
          [94, 150, 0.5],
          [460, 150, 0.5],
          [830, 150, 0.5],
        ],
      },
      {
        id: 'starter_subtitle',
        type: 'text',
        layer: 2,
        x: 96,
        y: 134,
        width: 820,
        height: 36,
        rotation: 0,
        createdAt: baseTime + 1200,
        author: 'Instructor',
        style: { color: '#334155', size: 1.5, opacity: 1, fontSize: 21 },
        tags: ['lecture'],
        label: 'Objective Note',
        text: 'Compare quadratic bending moment curve against sinusoidal deflection.',
      },
      {
        id: 'starter_graph_01',
        type: 'graph',
        layer: 3,
        x: 96,
        y: 210,
        width: 860,
        height: 540,
        rotation: 0,
        createdAt: baseTime + 2000,
        author: 'Instructor',
        style: { color: '#2563eb', size: 2.5, opacity: 1 },
        tags: ['stem', 'graph'],
        label: 'Quadratic & Sine Plot',
        graphConfig: {
          equations: [
            { id: 'eq1', expression: '0.25*x^2 - 3', color: '#2563eb', visible: true },
            { id: 'eq2', expression: '2*sin(x)', color: '#059669', visible: true },
          ],
          xMin: -6,
          xMax: 6,
          yMin: -5,
          yMax: 5,
          showGrid: true,
        },
      },
      {
        id: 'starter_math_01',
        type: 'math',
        layer: 4,
        x: 1030,
        y: 210,
        width: 790,
        height: 156,
        rotation: 0,
        createdAt: baseTime + 3000,
        author: 'Instructor',
        style: { color: '#0f172a', size: 2, opacity: 1, fontSize: 28 },
        tags: ['formula', 'calculus'],
        label: 'Definite Integral Formula',
        latex: '\\int_{-2\\sqrt{3}}^{2\\sqrt{3}} \\left(3 - \\frac{x^2}{4}\\right) dx = 8\\sqrt{3} \\approx 13.86',
      },
      {
        id: 'starter_beam_rect',
        type: 'rect',
        layer: 3,
        x: 1140,
        y: 484,
        width: 340,
        height: 82,
        rotation: 0,
        createdAt: baseTime + 4000,
        author: 'Instructor',
        style: { color: '#1e293b', fillColor: 'rgba(37, 99, 235, 0.08)', size: 3, opacity: 1, lineStyle: 'solid' },
        tags: ['structural', 'blueprint'],
        label: 'Simply Supported Beam',
      },
      beamLengthObj,
      {
        id: 'starter_callout_01',
        type: 'callout',
        layer: 6,
        x: 1080,
        y: 660,
        width: 680,
        height: 120,
        rotation: 0,
        createdAt: baseTime + 6000,
        author: 'Instructor',
        style: { color: '#d97706', fillColor: '#fffbeb', size: 2, opacity: 1, fontSize: 19 },
        tags: ['review', 'exam-hint'],
        label: 'Peak Moment Callout',
        text: 'Maximum shear occurs at supports; zero shear at mid-span x = 0.',
        calloutAnchor: { x: 1310, y: 566 },
      },
      {
        id: 'starter_sticky_01',
        type: 'sticky',
        layer: 6,
        x: 96,
        y: 800,
        width: 440,
        height: 190,
        rotation: 0,
        createdAt: baseTime + 7000,
        author: 'Instructor',
        style: { color: '#1e293b', fillColor: '#fef9c3', size: 1, opacity: 1, fontSize: 18 },
        tags: ['homework'],
        label: 'Class Exercise',
        text: 'Class Exercise:\nCalibrate span to 1:50 cm and compute cross-section area using the Area tool.',
      },
      {
        id: 'starter_bookmark_01',
        type: 'bookmark',
        layer: 7,
        x: 580,
        y: 820,
        width: 376,
        height: 54,
        rotation: 0,
        createdAt: baseTime + 8000,
        author: 'Instructor',
        style: { color: '#2563eb', size: 1.5, opacity: 1, fontSize: 16 },
        tags: ['navigation'],
        label: 'Jump to Geometry Lab',
        text: 'Next: Blueprint Takeoff Sheet',
        targetPageId: 'page_lesson_02',
      },
    ],
  };

  const page2: BoardPage = {
    id: 'page_lesson_02',
    title: '02. Structural Takeoff & Angles',
    width: DEFAULT_PAGE_WIDTH,
    height: DEFAULT_PAGE_HEIGHT,
    rotation: 0,
    background: 'dot',
    scale: { pixelsPerUnit: 42.5, unit: 'cm', preset: '1:50' },
    objects: [
      {
        id: 'starter_p2_title',
        type: 'text',
        layer: 2,
        x: 96,
        y: 68,
        width: 780,
        height: 52,
        rotation: 0,
        createdAt: baseTime + 9000,
        author: 'Instructor',
        style: { color: '#0f172a', size: 2, opacity: 1, fontSize: 36 },
        tags: ['geometry', 'takeoff'],
        label: 'Sheet 2 Heading',
        text: 'Truss Geometry & Area Takeoff Practice',
      },
      recalcMeasurementObject(
        {
          id: 'starter_p2_area',
          type: 'measurement_area',
          layer: 3,
          x: 160,
          y: 230,
          width: 680,
          height: 420,
          rotation: 0,
          createdAt: baseTime + 9500,
          author: 'Instructor',
          style: { color: '#059669', fillColor: 'rgba(5, 150, 105, 0.14)', size: 3, opacity: 1, lineStyle: 'solid' },
          tags: ['takeoff', 'area'],
          label: 'Truss Panel Area',
          points: [
            [160, 650],
            [500, 230],
            [840, 650],
          ],
        },
        { pixelsPerUnit: 42.5, unit: 'cm', preset: '1:50' }
      ),
      {
        id: 'starter_p2_cloud',
        type: 'cloud',
        layer: 4,
        x: 1020,
        y: 240,
        width: 640,
        height: 220,
        rotation: 0,
        createdAt: baseTime + 10000,
        author: 'Instructor',
        style: { color: '#dc2626', size: 2.2, opacity: 1, lineStyle: 'solid' },
        tags: ['review', 'revision'],
        label: 'Revision Cloud — Verify Gusset Plate',
        text: 'Verify 60° gusset plate angle using Protractor',
      },
    ],
  };

  return {
    id: 'doc_slateboard_main',
    title: 'Calculus & Structural Geometry Lab',
    updatedAt: baseTime + 10000,
    activePageId: page1.id,
    pages: [page1, page2],
  };
}

export function createInitialHistory(doc: WhiteboardDocument): HistoryStack {
  return { past: [], present: doc, future: [] };
}

export function pushHistory(stack: HistoryStack, nextDoc: WhiteboardDocument, maxDepth = 80): HistoryStack {
  const past = [...stack.past, stack.present];
  if (past.length > maxDepth) {
    past.shift();
  }
  return {
    past,
    present: { ...nextDoc, updatedAt: Date.now() },
    future: [],
  };
}

export function undoHistory(stack: HistoryStack): HistoryStack {
  if (stack.past.length === 0) return stack;
  const previous = stack.past[stack.past.length - 1];
  return {
    past: stack.past.slice(0, -1),
    present: previous,
    future: [stack.present, ...stack.future],
  };
}

export function redoHistory(stack: HistoryStack): HistoryStack {
  if (stack.future.length === 0) return stack;
  const next = stack.future[0];
  return {
    past: [...stack.past, stack.present],
    present: next,
    future: stack.future.slice(1),
  };
}

export function getActivePage(doc: WhiteboardDocument): BoardPage {
  return doc.pages.find((p) => p.id === doc.activePageId) || doc.pages[0];
}

export function updatePageInDoc(
  doc: WhiteboardDocument,
  pageId: string,
  updater: (page: BoardPage) => BoardPage
): WhiteboardDocument {
  return {
    ...doc,
    updatedAt: Date.now(),
    pages: doc.pages.map((p) => (p.id === pageId ? updater(p) : p)),
  };
}

export function addObjectIdempotent(
  doc: WhiteboardDocument,
  pageId: string,
  object: BoardObject
): WhiteboardDocument {
  return updatePageInDoc(doc, pageId, (page) => {
    if (page.objects.some((existing) => existing.id === object.id)) {
      return page; // Idempotent guard against duplicate WS/reconnect broadcasts
    }
    const maxLayer = page.objects.reduce((m, o) => Math.max(m, o.layer), 0);
    const nextObj = object.layer ? object : { ...object, layer: maxLayer + 1 };
    return {
      ...page,
      objects: [...page.objects, nextObj],
    };
  });
}

export function updateObjectInPage(
  doc: WhiteboardDocument,
  pageId: string,
  objectId: string,
  patch: Partial<BoardObject>
): WhiteboardDocument {
  return updatePageInDoc(doc, pageId, (page) => ({
    ...page,
    objects: page.objects.map((o) => {
      if (o.id !== objectId) return o;
      const merged = { ...o, ...patch };
      return recalcMeasurementObject(merged, page.scale);
    }),
  }));
}

export function deleteObjectsFromPage(
  doc: WhiteboardDocument,
  pageId: string,
  objectIds: string[]
): WhiteboardDocument {
  const idSet = new Set(objectIds);
  return updatePageInDoc(doc, pageId, (page) => ({
    ...page,
    objects: page.objects.filter((o) => !idSet.has(o.id)),
  }));
}

export function recalibratePageScale(
  doc: WhiteboardDocument,
  pageId: string,
  newScale: PageScale
): WhiteboardDocument {
  return updatePageInDoc(doc, pageId, (page) => ({
    ...page,
    scale: newScale,
    objects: page.objects.map((o) => recalcMeasurementObject(o, newScale)),
  }));
}

export function reorderPages(doc: WhiteboardDocument, fromIndex: number, toIndex: number): WhiteboardDocument {
  if (
    fromIndex === toIndex ||
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= doc.pages.length ||
    toIndex >= doc.pages.length
  ) {
    return doc;
  }
  const pages = [...doc.pages];
  const [moved] = pages.splice(fromIndex, 1);
  pages.splice(toIndex, 0, moved);
  return { ...doc, updatedAt: Date.now(), pages };
}

export function duplicatePage(doc: WhiteboardDocument, pageId: string): WhiteboardDocument {
  const idx = doc.pages.findIndex((p) => p.id === pageId);
  if (idx === -1) return doc;
  const source = doc.pages[idx];
  const copy: BoardPage = {
    ...source,
    id: createId('page'),
    title: `${source.title} (Copy)`,
    objects: source.objects.map((o) => ({ ...o, id: createId(o.type) })),
  };
  const pages = [...doc.pages];
  pages.splice(idx + 1, 0, copy);
  return { ...doc, activePageId: copy.id, updatedAt: Date.now(), pages };
}

export function deletePage(doc: WhiteboardDocument, pageId: string): WhiteboardDocument {
  if (doc.pages.length <= 1) return doc;
  const pages = doc.pages.filter((p) => p.id !== pageId);
  const activePageId = doc.activePageId === pageId ? pages[0].id : doc.activePageId;
  return { ...doc, activePageId, updatedAt: Date.now(), pages };
}

export function rotatePage(doc: WhiteboardDocument, pageId: string, deltaDeg = 90): WhiteboardDocument {
  return updatePageInDoc(doc, pageId, (page) => ({
    ...page,
    rotation: ((page.rotation + deltaDeg) % 360 + 360) % 360,
  }));
}

export function resizePage(
  doc: WhiteboardDocument,
  pageId: string,
  width: number,
  height: number
): WhiteboardDocument {
  const safeW = Math.max(320, Math.round(width));
  const safeH = Math.max(240, Math.round(height));
  return updatePageInDoc(doc, pageId, (page) => ({
    ...page,
    width: safeW,
    height: safeH,
  }));
}

export function resizeAllPages(
  doc: WhiteboardDocument,
  width: number,
  height: number
): WhiteboardDocument {
  const safeW = Math.max(320, Math.round(width));
  const safeH = Math.max(240, Math.round(height));
  return {
    ...doc,
    updatedAt: Date.now(),
    pages: doc.pages.map((p) => ({
      ...p,
      width: safeW,
      height: safeH,
    })),
  };
}

export function changeObjectZOrder(
  doc: WhiteboardDocument,
  pageId: string,
  objectId: string,
  direction: 'front' | 'back'
): WhiteboardDocument {
  return updatePageInDoc(doc, pageId, (page) => {
    const layers = page.objects.map((o) => o.layer);
    const maxL = layers.length ? Math.max(...layers) : 1;
    const minL = layers.length ? Math.min(...layers) : 1;
    return {
      ...page,
      objects: page.objects.map((o) =>
        o.id === objectId ? { ...o, layer: direction === 'front' ? maxL + 1 : minL - 1 } : o
      ),
    };
  });
}

export function applySyncEvent(doc: WhiteboardDocument, event: BoardSyncEvent): WhiteboardDocument {
  switch (event.type) {
    case 'object:created':
      return addObjectIdempotent(doc, event.pageId, event.object);
    case 'object:updated':
      return updateObjectInPage(doc, event.pageId, event.objectId, event.patch);
    case 'object:deleted':
      return deleteObjectsFromPage(doc, event.pageId, [event.objectId]);
    case 'page:updated':
      return updatePageInDoc(doc, event.pageId, (page) => ({ ...page, ...event.patch }));
    case 'doc:replaced':
      return event.document;
    default:
      return doc;
  }
}
