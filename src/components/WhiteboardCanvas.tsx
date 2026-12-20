import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  Maximize2,
  Minus,
  Plus,
  Map as MapIcon,
  Layers,
  Lock,
  Unlock,
  Trash2,
  Bookmark,
  ArrowUpToLine,
  ArrowDownToLine,
  Copy,
} from 'lucide-react';
import {
  BoardObject,
  BoardPage,
  ClassroomParticipant,
  CurtainState,
  GeometryKitState,
  LineStyle,
  LiveCursorState,
  MeasurementUnit,
  PageScale,
  StylusButtonMode,
  ThemeMode,
  ToolId,
  ViewMode,
  ViewportState,
} from '../types/whiteboard';
import {
  buildSnappedShapeFromFreehand,
  calibrateScaleFromTwoPoints,
  computeCursorZoomViewport,
  computeLineAngleDeg,
  computePinchZoomViewport,
  getObjectBounds,
  getPointsBounds,
  isPointInPolygon,
  isPointInsideObject,
  recalcMeasurementObject,
  resizeSnappedShapeFromPointer,
  screenToWorld,
  snapPointToAngle,
} from '../utils/geometryEngine';
import { drawBoardObject, drawPageBackground } from '../utils/canvasRenderer';
import { createId } from '../utils/boardState';
import { GeometryKitOverlay } from './GeometryKitOverlay';
import { CurtainSpotlightOverlay } from './CurtainSpotlightOverlay';

interface LaserTrailPoint {
  x: number;
  y: number;
  time: number;
}

interface WhiteboardCanvasProps {
  pages: BoardPage[];
  activePage: BoardPage;
  viewMode: ViewMode;
  themeMode: ThemeMode;
  viewport: ViewportState;
  onViewportChange: (vp: ViewportState) => void;
  activeTool: ToolId;
  strokeColor: string;
  fillColor: string;
  strokeSize: number;
  strokeOpacity: number;
  lineStyle: LineStyle;
  fontSize: number;
  inkToShapeEnabled: boolean;
  palmRejection: boolean;
  stylusButtonMode: StylusButtonMode;
  onSelectTool: (tool: ToolId) => void;
  onStylusToolToggle?: (nextTool: ToolId) => void;
  liveCursorRef?: React.MutableRefObject<LiveCursorState | null>;
  frozenForStudent: boolean;
  selectedIds: string[];
  onSelectIds: (ids: string[]) => void;
  onCreateObject: (pageId: string, obj: BoardObject) => void;
  onUpdateObject: (pageId: string, objectId: string, patch: Partial<BoardObject>, recordHistory?: boolean) => void;
  onDeleteObjects: (pageId: string, objectIds: string[]) => void;
  onChangeZOrder: (pageId: string, objectId: string, dir: 'front' | 'back') => void;
  onCalibrateScale: (pageId: string, scale: PageScale) => void;
  onSelectPage: (pageId: string) => void;
  onSaveToLibrary: (obj: BoardObject) => void;
  onCursorMove?: (x: number, y: number, pageId: string) => void;
  remoteParticipants: ClassroomParticipant[];
  selfClientId: string;
  geometryKit: GeometryKitState;
  onGeometryKitChange: (updater: (prev: GeometryKitState) => GeometryKitState) => void;
  curtain: CurtainState;
  onCurtainChange: (updater: (prev: CurtainState) => CurtainState) => void;
  replayLimit: number | null;
  canvasExportRef: React.MutableRefObject<HTMLCanvasElement | null>;
  activeCanvasExportRef?: React.MutableRefObject<HTMLCanvasElement | null>;
  onDropFiles: (files: FileList) => void;
  toolbarDock: 'left' | 'bottom' | 'hidden';
}

const PAGE_GAP = 48;
const INK_HOLD_DELAY_MS = 400;
const INK_HOLD_MOVE_TOLERANCE_PX = 8;
const KATEX_CACHE_MAX = 128;
const katexHtmlCache = new Map<string, string>();

function renderKatexCached(latex: string): string {
  const cached = katexHtmlCache.get(latex);
  if (cached !== undefined) return cached;
  let html: string;
  try {
    html = katex.renderToString(latex, {
      throwOnError: false,
      displayMode: true,
    });
  } catch {
    html = latex;
  }
  if (katexHtmlCache.size >= KATEX_CACHE_MAX) {
    const oldest = katexHtmlCache.keys().next().value;
    if (oldest !== undefined) katexHtmlCache.delete(oldest);
  }
  katexHtmlCache.set(latex, html);
  return html;
}

export const WhiteboardCanvas: React.FC<WhiteboardCanvasProps> = ({
  pages,
  activePage,
  viewMode,
  themeMode,
  viewport,
  onViewportChange,
  activeTool,
  strokeColor,
  fillColor,
  strokeSize,
  strokeOpacity,
  lineStyle,
  fontSize,
  inkToShapeEnabled,
  palmRejection,
  stylusButtonMode,
  onSelectTool,
  onStylusToolToggle,
  liveCursorRef,
  frozenForStudent,
  selectedIds,
  onSelectIds,
  onCreateObject,
  onUpdateObject,
  onDeleteObjects,
  onChangeZOrder,
  onCalibrateScale,
  onSelectPage,
  onSaveToLibrary,
  onCursorMove,
  remoteParticipants,
  selfClientId,
  geometryKit,
  onGeometryKitChange,
  curtain,
  onCurtainChange,
  replayLimit,
  canvasExportRef,
  activeCanvasExportRef,
  onDropFiles,
  toolbarDock,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const staticCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const liveCursorDomRef = useRef<HTMLDivElement | null>(null);
  const stylusBarrelDownRef = useRef(false);
  const stylusTailActiveRef = useRef(false);
  const stylusPrevToolRef = useRef<ToolId>('pen');
  const activeToolRef = useRef<ToolId>(activeTool);
  activeToolRef.current = activeTool;
  const stylusButtonModeRef = useRef<StylusButtonMode>(stylusButtonMode);
  stylusButtonModeRef.current = stylusButtonMode;

  const updateLiveCursorOverlay = useCallback(
    (
      screenX: number,
      screenY: number,
      worldX: number,
      worldY: number,
      visible: boolean,
      pressed: boolean,
      pointerType: string,
      toolOverride?: ToolId
    ) => {
      const tool = toolOverride ?? activeToolRef.current;
      if (liveCursorRef) {
        liveCursorRef.current = {
          visible,
          x: worldX,
          y: worldY,
          pageId: activePage.id,
          tool,
          color: strokeColor,
          size: strokeSize,
          pressed,
          pointerType,
          updatedAt: performance.now(),
        };
      }
      const el = liveCursorDomRef.current;
      if (!el) return;
      if (!visible || pointerType === 'touch') {
        el.style.opacity = '0';
        return;
      }
      el.style.opacity = '1';
      el.style.transform = `translate3d(${screenX}px, ${screenY}px, 0)`;
      el.dataset.pressed = pressed ? 'true' : 'false';
      el.dataset.tool = tool;
    },
    [activePage.id, liveCursorRef, strokeColor, strokeSize]
  );

  const toggleStylusPenEraser = useCallback(() => {
    const curr = activeToolRef.current;
    const next: ToolId = curr === 'eraser' ? 'pen' : 'eraser';
    onSelectTool(next);
    onStylusToolToggle?.(next);
    return next;
  }, [onSelectTool, onStylusToolToggle]);

  const [containerSize, setContainerSize] = useState({ width: 1200, height: 760 });
  const containerMeasuredRef = useRef(false);
  const autoFittedKeyRef = useRef<string>('');
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [spacePressed, setSpacePressed] = useState(false);
  const [assetVersion, setAssetVersion] = useState(0);

  // Active in-progress interaction refs (zero React re-render lag during 60-240Hz drawing)
  const draftObjectRef = useRef<BoardObject | null>(null);
  const lassoPointsRef = useRef<[number, number][]>([]);
  const cursorWorldRef = useRef<{ x: number; y: number } | null>(null);
  const activeRafRef = useRef<number | null>(null);
  const renderActiveCanvasRef = useRef<() => void>(() => {});
  const scheduleActiveCanvasRender = useCallback(() => {
    if (activeRafRef.current !== null) return;
    activeRafRef.current = requestAnimationFrame(() => {
      activeRafRef.current = null;
      renderActiveCanvasRef.current();
    });
  }, []);
  const setDraftObject = useCallback(
    (val: BoardObject | null | ((prev: BoardObject | null) => BoardObject | null)) => {
      draftObjectRef.current = typeof val === 'function' ? val(draftObjectRef.current) : val;
      scheduleActiveCanvasRender();
    },
    [scheduleActiveCanvasRender]
  );
  const setLassoPoints = useCallback(
    (pts: [number, number][]) => {
      lassoPointsRef.current = pts;
      scheduleActiveCanvasRender();
    },
    [scheduleActiveCanvasRender]
  );
  const [multiPoints, setMultiPoints] = useState<[number, number][]>([]);

  // Calibration modal prompt after 2-point drag
  const [pendingCalibration, setPendingCalibration] = useState<{
    p1: [number, number];
    p2: [number, number];
    distanceInput: string;
    unit: MeasurementUnit;
  } | null>(null);

  // Inline text / sticky / callout / link / bookmark editor
  const [inlinePrompt, setInlinePrompt] = useState<{
    type: 'text' | 'sticky' | 'callout' | 'cloud' | 'hyperlink' | 'bookmark';
    x: number;
    y: number;
    value: string;
    urlValue?: string;
    targetPageId?: string;
  } | null>(null);

  // Inline audio note recording state
  const [audioRecordingAt, setAudioRecordingAt] = useState<{ x: number; y: number } | null>(null);
  const audioRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioStartRef = useRef<number>(0);

  // Pointer drag state ref (zero re-render lag)
  const interactionRef = useRef<{
    mode:
      | 'none'
      | 'pan'
      | 'pinch'
      | 'draw'
      | 'ink-shape-hold'
      | 'shape'
      | 'drag-obj'
      | 'resize-obj'
      | 'lasso'
      | 'calibrate'
      | 'laser';
    startScreenX: number;
    startScreenY: number;
    startWorldX: number;
    startWorldY: number;
    origViewportX: number;
    origViewportY: number;
    dragStartObjects?: Map<string, BoardObject>;
    resizeTargetId?: string;
  }>({
    mode: 'none',
    startScreenX: 0,
    startScreenY: 0,
    startWorldX: 0,
    startWorldY: 0,
    origViewportX: 0,
    origViewportY: 0,
  });

  // Draw & Hold Ink-to-Shape snapping + live hold-drag resize refs & indicator state
  const inkToShapeEnabledRef = useRef<boolean>(inkToShapeEnabled);
  inkToShapeEnabledRef.current = inkToShapeEnabled;
  const inkHoldTimerRef = useRef<number | null>(null);
  const inkHoldAnchorRef = useRef<{
    screenX: number;
    screenY: number;
    worldX: number;
    worldY: number;
  } | null>(null);
  const inkHoldShapeRef = useRef<{
    baseShape: BoardObject;
    anchorWorld: { x: number; y: number };
    scalePercent: number;
  } | null>(null);
  const [inkHoldCue, setInkHoldCueState] = useState<{
    label: string;
    type: BoardObject['type'];
    scalePercent: number;
  } | null>(null);
  const inkHoldCueRef = useRef<{
    label: string;
    type: BoardObject['type'];
    scalePercent: number;
  } | null>(null);
  const setInkHoldCue = useCallback(
    (
      val:
        | { label: string; type: BoardObject['type']; scalePercent: number }
        | null
        | ((
            prev: { label: string; type: BoardObject['type']; scalePercent: number } | null
          ) => { label: string; type: BoardObject['type']; scalePercent: number } | null)
    ) => {
      setInkHoldCueState((prev) => {
        const next = typeof val === 'function' ? val(prev) : val;
        inkHoldCueRef.current = next;
        return next;
      });
    },
    []
  );

  const clearInkHold = useCallback(() => {
    if (inkHoldTimerRef.current !== null) {
      window.clearTimeout(inkHoldTimerRef.current);
      inkHoldTimerRef.current = null;
    }
    inkHoldAnchorRef.current = null;
    inkHoldShapeRef.current = null;
    if (inkHoldCueRef.current !== null) {
      inkHoldCueRef.current = null;
      setInkHoldCueState(null);
    }
  }, []);

  useEffect(() => {
    return () => {
      if (inkHoldTimerRef.current !== null) {
        window.clearTimeout(inkHoldTimerRef.current);
      }
      if (activeRafRef.current !== null) {
        cancelAnimationFrame(activeRafRef.current);
      }
    };
  }, []);

  const scheduleInkHoldCheck = useCallback(
    (screenX: number, screenY: number, worldX: number, worldY: number) => {
      if (!inkToShapeEnabledRef.current || interactionRef.current.mode !== 'draw') {
        return;
      }
      const prevAnchor = inkHoldAnchorRef.current;
      if (
        prevAnchor &&
        inkHoldTimerRef.current !== null &&
        Math.hypot(screenX - prevAnchor.screenX, screenY - prevAnchor.screenY) <= INK_HOLD_MOVE_TOLERANCE_PX
      ) {
        // Pointer is holding steady within finger/stylus jitter tolerance — keep countdown running
        return;
      }

      if (inkHoldTimerRef.current !== null) {
        window.clearTimeout(inkHoldTimerRef.current);
      }
      inkHoldAnchorRef.current = { screenX, screenY, worldX, worldY };

      inkHoldTimerRef.current = window.setTimeout(() => {
        inkHoldTimerRef.current = null;
        if (interactionRef.current.mode !== 'draw' || !inkToShapeEnabledRef.current) return;
        const currentDraft = draftObjectRef.current;
        if (!currentDraft || currentDraft.type !== 'freehand') return;

        const snapped = buildSnappedShapeFromFreehand(currentDraft);
        if (!snapped) return;

        const anchor = inkHoldAnchorRef.current
          ? { x: inkHoldAnchorRef.current.worldX, y: inkHoldAnchorRef.current.worldY }
          : { x: worldX, y: worldY };

        interactionRef.current.mode = 'ink-shape-hold';
        inkHoldShapeRef.current = {
          baseShape: snapped,
          anchorWorld: anchor,
          scalePercent: 100,
        };
        setDraftObject(snapped);
        setInkHoldCue({
          label: snapped.label || snapped.type,
          type: snapped.type,
          scalePercent: 100,
        });
      }, INK_HOLD_DELAY_MS);
    },
    [setDraftObject]
  );

  // Multi-touch two-finger pinch-to-zoom & pan tracking
  const activeTouchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{
    viewport: ViewportState;
    p1: { x: number; y: number };
    p2: { x: number; y: number };
    ids: [number, number];
  } | null>(null);
  const viewportRef = useRef<ViewportState>(viewport);
  viewportRef.current = viewport;
  const viewModeRef = useRef<ViewMode>(viewMode);
  viewModeRef.current = viewMode;
  const onViewportChangeRef = useRef(onViewportChange);
  onViewportChangeRef.current = onViewportChange;

  const laserTrailRef = useRef<LaserTrailPoint[]>([]);
  const lastCursorEmitRef = useRef<number>(0);

  // Compute vertical offsets for Continuous Scroll vs Slide mode
  const pageLayout = useMemo(() => {
    if (viewMode === 'slide') {
      return [{ page: activePage, offsetY: 0 }];
    }
    let y = 0;
    return pages.map((page) => {
      const entry = { page, offsetY: y };
      y += page.height + PAGE_GAP;
      return entry;
    });
  }, [pages, activePage, viewMode]);

  // Measure container size responsively
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0].contentRect;
      containerMeasuredRef.current = true;
      setContainerSize({ width: Math.max(300, Math.round(rect.width)), height: Math.max(300, Math.round(rect.height)) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Spacebar hand-pan & keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if (e.code === 'Space') {
        setSpacePressed(true);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0) {
        e.preventDefault();
        onDeleteObjects(activePage.id, selectedIds);
        onSelectIds([]);
      } else if (e.key === 'Escape') {
        clearInkHold();
        interactionRef.current.mode = 'none';
        setMultiPoints([]);
        setDraftObject(null);
        setInlinePrompt(null);
        onSelectIds([]);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpacePressed(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activePage.id, clearInkHold, onDeleteObjects, onSelectIds, selectedIds, setDraftObject]);

  const handleAssetLoad = useCallback(() => {
    setAssetVersion((v) => v + 1);
  }, []);

  // --- LAYER 1-3: Static Canvas Render (Background + Behind-Text Highlights + Finalized Objects) ---
  useEffect(() => {
    const canvas = staticCanvasRef.current;
    if (!canvas) return;
    canvasExportRef.current = canvas;
    if (activeCanvasExportRef) {
      activeCanvasExportRef.current = activeCanvasRef.current;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(containerSize.width * dpr);
    const targetH = Math.round(containerSize.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);
    // Outer infinite workspace backdrop
    ctx.fillStyle = themeMode === 'dark' ? '#090d16' : '#e2e8f0';
    ctx.fillRect(0, 0, containerSize.width, containerSize.height);

    ctx.translate(viewport.x, viewport.y);
    ctx.scale(viewport.zoom, viewport.zoom);

    // Viewport world Y bounds for culling offscreen pages in continuous scroll mode
    const visWorldTop = -viewport.y / Math.max(0.05, viewport.zoom) - 120;
    const visWorldBottom = (containerSize.height - viewport.y) / Math.max(0.05, viewport.zoom) + 120;

    for (const { page, offsetY } of pageLayout) {
      if (viewMode === 'scroll' && (offsetY + page.height < visWorldTop || offsetY > visWorldBottom)) {
        continue;
      }
      ctx.save();
      ctx.translate(0, offsetY);

      if (page.rotation) {
        ctx.translate(page.width / 2, page.height / 2);
        ctx.rotate((page.rotation * Math.PI) / 180);
        ctx.translate(-page.width / 2, -page.height / 2);
      }

      // Page subtle elevation shadow
      ctx.save();
      ctx.shadowColor = themeMode === 'dark' ? 'rgba(0,0,0,0.45)' : 'rgba(15,23,42,0.12)';
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 6;
      ctx.fillStyle = page.background === 'chalkboard' ? '#162722' : themeMode === 'dark' ? '#0f172a' : '#ffffff';
      ctx.fillRect(0, 0, page.width, page.height);
      ctx.restore();

      // Layer 1: Document background & grids
      drawPageBackground(ctx, page, themeMode, handleAssetLoad);

      // Apply stroke-by-stroke replay slice if active on current page
      const visibleObjects =
        replayLimit !== null && page.id === activePage.id
          ? page.objects.slice(0, replayLimit)
          : page.objects;

      // Layer 2: Behind-text highlights (multiply composite pass)
      const behindHighlights = visibleObjects
        .filter((o) => o.type === 'highlighter' && o.style.behindText !== false)
        .sort((a, b) => a.layer - b.layer);
      for (const obj of behindHighlights) {
        drawBoardObject(ctx, obj, {
          themeMode,
          isChalkboard: page.background === 'chalkboard',
          onAssetLoad: handleAssetLoad,
        });
      }

      // Layer 3: Regular finalized vector markups
      const regularObjects = visibleObjects
        .filter((o) => !(o.type === 'highlighter' && o.style.behindText !== false))
        .sort((a, b) => a.layer - b.layer);
      for (const obj of regularObjects) {
        drawBoardObject(ctx, obj, {
          themeMode,
          isChalkboard: page.background === 'chalkboard',
          onAssetLoad: handleAssetLoad,
        });
      }

      ctx.restore();
    }

    ctx.restore();
  }, [
    pageLayout,
    containerSize,
    viewport,
    themeMode,
    replayLimit,
    activePage.id,
    viewMode,
    assetVersion,
    handleAssetLoad,
    canvasExportRef,
    activeCanvasExportRef,
  ]);

  // --- LAYER 4: Active Top Canvas Render (Active Stroke, Selection Marquee, Polylength Preview, Laser Trail) ---
  const renderActiveCanvas = useCallback(() => {
    const canvas = activeCanvasRef.current;
    if (!canvas) return;
    if (activeCanvasExportRef) {
      activeCanvasExportRef.current = canvas;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(containerSize.width * dpr);
    const targetH = Math.round(containerSize.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.translate(viewport.x, viewport.y);
    ctx.scale(viewport.zoom, viewport.zoom);

    const activeEntry = pageLayout.find((e) => e.page.id === activePage.id) || pageLayout[0];
    const pageOffsetY = activeEntry ? activeEntry.offsetY : 0;
    const activeDraft = draftObjectRef.current;
    const activeLasso = lassoPointsRef.current;
    const activeCursor = cursorWorldRef.current;
    const activeHoldCue = inkHoldCueRef.current;

    ctx.save();
    ctx.translate(0, pageOffsetY);

    // 1. Draft in-progress object
    if (activeDraft) {
      drawBoardObject(ctx, activeDraft, {
        themeMode,
        isChalkboard: activePage.background === 'chalkboard',
      });

      // Live Ink-to-Shape Hold & Resize guide overlay
      if (activeHoldCue) {
        const invZ = 1 / Math.max(0.25, viewport.zoom);
        const b = getObjectBounds(activeDraft);
        ctx.save();

        if (activeDraft.type === 'line' && activeDraft.points && activeDraft.points.length >= 2) {
          const [p1, p2] = activeDraft.points;
          for (const pt of [p1, p2]) {
            ctx.beginPath();
            ctx.arc(pt[0], pt[1], 5 * invZ, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 2 * invZ;
            ctx.stroke();
          }
        } else {
          const cx = activeDraft.x + activeDraft.width / 2;
          const cy = activeDraft.y + activeDraft.height / 2;

          // Subtle dashed guide frame around the snapped shape
          ctx.strokeStyle = 'rgba(37, 99, 235, 0.55)';
          ctx.lineWidth = 1.4 * invZ;
          ctx.setLineDash([5 * invZ, 4 * invZ]);
          ctx.strokeRect(b.minX - 2 * invZ, b.minY - 2 * invZ, b.width + 4 * invZ, b.height + 4 * invZ);

          // Center anchor crosshair + radial guide to live pointer
          ctx.setLineDash([3 * invZ, 3 * invZ]);
          if (activeCursor) {
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(activeCursor.x, activeCursor.y);
            ctx.stroke();

            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(activeCursor.x, activeCursor.y, 4.5 * invZ, 0, Math.PI * 2);
            ctx.fillStyle = '#ffffff';
            ctx.fill();
            ctx.strokeStyle = '#2563eb';
            ctx.lineWidth = 2 * invZ;
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(cx, cy, 3 * invZ, 0, Math.PI * 2);
          ctx.fillStyle = '#2563eb';
          ctx.fill();
        }

        // Compact floating dimension / scale readout above the snapped shape
        const sizeInfo =
          activeDraft.type === 'line' && activeDraft.points && activeDraft.points.length >= 2
            ? `${Math.round(Math.hypot(activeDraft.points[1][0] - activeDraft.points[0][0], activeDraft.points[1][1] - activeDraft.points[0][1]))} px · ${computeLineAngleDeg(activeDraft.points[0], activeDraft.points[1])}°`
            : `${Math.round(activeDraft.width)} × ${Math.round(activeDraft.height)} · ${activeHoldCue.scalePercent}%`;
        const badgeText = `${activeHoldCue.label} · ${sizeInfo} · Move to resize`;

        ctx.font = `600 ${11 * invZ}px Inter, system-ui, sans-serif`;
        const textW = ctx.measureText(badgeText).width;
        const padX = 8 * invZ;
        const badgeH = 22 * invZ;
        const badgeW = textW + padX * 2;
        const badgeX = b.minX + b.width / 2 - badgeW / 2;
        const badgeY = b.minY - badgeH - 10 * invZ;

        ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6 * invZ);
        ctx.fill();
        ctx.strokeStyle = 'rgba(59, 130, 246, 0.7)';
        ctx.lineWidth = 1 * invZ;
        ctx.stroke();

        ctx.fillStyle = '#f8fafc';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5 * invZ);
        ctx.restore();
      }
    }

    // 2. Multi-point polygon / polylength / area preview
    if (multiPoints.length > 0) {
      const previewPts = activeCursor ? [...multiPoints, [activeCursor.x, activeCursor.y] as [number, number]] : multiPoints;
      const previewObj = recalcMeasurementObject(
        {
          id: 'preview_multi',
          type:
            activeTool === 'measure_area'
              ? 'measurement_area'
              : activeTool === 'measure_polylength'
                ? 'measurement_polylength'
                : 'polygon',
          layer: 99,
          x: 0,
          y: 0,
          width: 0,
          height: 0,
          rotation: 0,
          createdAt: 0,
          style: {
            color: strokeColor,
            fillColor: activeTool === 'measure_area' ? 'rgba(5,150,105,0.14)' : fillColor,
            size: strokeSize,
            opacity: 0.9,
            lineStyle,
          },
          tags: [],
          points: previewPts,
        },
        activePage.scale
      );
      drawBoardObject(ctx, previewObj, {
        themeMode,
        isChalkboard: activePage.background === 'chalkboard',
      });
    }

    // 3. Lasso selection polygon
    if (activeLasso.length > 1) {
      ctx.save();
      ctx.strokeStyle = '#2563eb';
      ctx.fillStyle = 'rgba(37, 99, 235, 0.1)';
      ctx.lineWidth = 1.5 / viewport.zoom;
      ctx.setLineDash([5 / viewport.zoom, 4 / viewport.zoom]);
      ctx.beginPath();
      activeLasso.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 4. Selection bounding boxes & resize handle
    if (selectedIds.length > 0) {
      for (const id of selectedIds) {
        const obj = activePage.objects.find((o) => o.id === id);
        if (!obj) continue;
        const b = getObjectBounds(obj);
        ctx.save();
        ctx.strokeStyle = obj.locked ? '#d97706' : '#2563eb';
        ctx.lineWidth = 1.6 / viewport.zoom;
        ctx.setLineDash([5 / viewport.zoom, 3 / viewport.zoom]);
        ctx.strokeRect(b.minX - 4, b.minY - 4, b.width + 8, b.height + 8);
        ctx.setLineDash([]);
        if (!obj.locked) {
          // Bottom-right resize handle
          const hs = 8 / viewport.zoom;
          ctx.fillStyle = '#ffffff';
          ctx.strokeStyle = '#2563eb';
          ctx.lineWidth = 2 / viewport.zoom;
          ctx.fillRect(b.maxX + 4 - hs / 2, b.maxY + 4 - hs / 2, hs, hs);
          ctx.strokeRect(b.maxX + 4 - hs / 2, b.maxY + 4 - hs / 2, hs, hs);
        }
        ctx.restore();
      }
    }

    // 5. Fading Laser Pointer Trail
    const now = performance.now();
    laserTrailRef.current = laserTrailRef.current.filter((p) => now - p.time < 900);
    if (laserTrailRef.current.length > 1) {
      for (let i = 1; i < laserTrailRef.current.length; i++) {
        const prev = laserTrailRef.current[i - 1];
        const curr = laserTrailRef.current[i];
        const age = (now - curr.time) / 900;
        const alpha = Math.max(0, 1 - age);
        ctx.save();
        ctx.strokeStyle = `rgba(239, 68, 68, ${alpha})`;
        ctx.lineWidth = (6 * alpha) / Math.max(0.5, viewport.zoom);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prev.x, prev.y);
        ctx.lineTo(curr.x, curr.y);
        ctx.stroke();
        ctx.restore();
      }
      const head = laserTrailRef.current[laserTrailRef.current.length - 1];
      ctx.save();
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(head.x, head.y, 5 / viewport.zoom, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.restore();
    ctx.restore();
  }, [
    containerSize,
    viewport,
    pageLayout,
    activePage,
    multiPoints,
    activeTool,
    strokeColor,
    fillColor,
    strokeSize,
    lineStyle,
    selectedIds,
    themeMode,
    activeCanvasExportRef,
  ]);

  renderActiveCanvasRef.current = renderActiveCanvas;

  useEffect(() => {
    renderActiveCanvas();
  }, [renderActiveCanvas]);

  // Animate fading laser pointer only while laser points exist (zero idle CPU!)
  useEffect(() => {
    let rafId: number | null = null;
    const tick = () => {
      if (laserTrailRef.current.length > 0) {
        renderActiveCanvas();
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };
    if (activeTool === 'laser') {
      rafId = requestAnimationFrame(tick);
    }
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [activeTool, renderActiveCanvas]);

  // Coordinate helper relative to active page
  const getLocalWorldPos = (clientX: number, clientY: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const world = screenToWorld(sx, sy, viewport);
    const entry = pageLayout.find((e) => e.page.id === activePage.id);
    return {
      x: world.x,
      y: world.y - (entry ? entry.offsetY : 0),
      screenX: sx,
      screenY: sy,
    };
  };

  // --- Non-passive Wheel & Trackpad Two-Finger Pinch Zoom ---
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let wheelRafId: number | null = null;
    let pendingViewport: ViewportState | null = null;
    const scheduleViewportUpdate = (nextVp: ViewportState) => {
      pendingViewport = nextVp;
      viewportRef.current = nextVp;
      if (wheelRafId !== null) return;
      wheelRafId = requestAnimationFrame(() => {
        wheelRafId = null;
        if (pendingViewport) {
          const vpToEmit = pendingViewport;
          pendingViewport = null;
          onViewportChangeRef.current(vpToEmit);
        }
      });
    };

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const vp = pendingViewport || viewportRef.current;
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;

      // Trackpad two-finger pinch-to-zoom (browsers emit wheel with ctrlKey=true) or Ctrl/Meta+scroll
      if (e.ctrlKey || e.metaKey) {
        const intensity = e.deltaMode === 1 ? 0.08 : 0.01;
        const rawFactor = Math.exp(-e.deltaY * intensity);
        const zoomFactor = Math.max(0.75, Math.min(1.35, rawFactor));
        scheduleViewportUpdate(computeCursorZoomViewport(vp, mx, my, zoomFactor));
        return;
      }

      // Two-finger move / pan on trackpad (and scroll pan) in both slide and scroll view modes
      if (e.deltaX !== 0 || e.deltaY !== 0) {
        const lineScale = e.deltaMode === 1 ? 18 : 1;
        scheduleViewportUpdate({
          ...vp,
          x: vp.x - e.deltaX * lineScale,
          y: vp.y - e.deltaY * lineScale,
        });
      }
    };

    // Safari / WebKit trackpad & touch gesture events (prevent native page zoom hijacking)
    let gestureBaseZoom = 1;
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureBaseZoom = (pendingViewport || viewportRef.current).zoom;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const ge = e as Event & { scale?: number; clientX?: number; clientY?: number };
      if (typeof ge.scale !== 'number' || !Number.isFinite(ge.scale)) return;
      const rect = el.getBoundingClientRect();
      const vp = pendingViewport || viewportRef.current;
      const targetZoom = Math.max(0.25, Math.min(4, gestureBaseZoom * ge.scale));
      const factor = targetZoom / vp.zoom;
      const mx = typeof ge.clientX === 'number' ? ge.clientX - rect.left : rect.width / 2;
      const my = typeof ge.clientY === 'number' ? ge.clientY - rect.top : rect.height / 2;
      scheduleViewportUpdate(computeCursorZoomViewport(vp, mx, my, factor));
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart, { passive: false });
    el.addEventListener('gesturechange', onGestureChange, { passive: false });
    return () => {
      if (wheelRafId !== null) cancelAnimationFrame(wheelRafId);
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
    };
  }, []);

  // --- Audio Note Recorder ---
  const toggleInlineAudioCapture = async (x: number, y: number) => {
    if (audioRecordingAt) {
      audioRecorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      audioChunksRef.current = [];
      audioStartRef.current = Date.now();
      setAudioRecordingAt({ x, y });
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      rec.onstop = () => {
        const dur = (Date.now() - audioStartRef.current) / 1000;
        const blob = new Blob(audioChunksRef.current, { type: 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => {
          onCreateObject(activePage.id, {
            id: createId('audio'),
            type: 'audio',
            layer: 0,
            x,
            y,
            width: 196,
            height: 40,
            rotation: 0,
            createdAt: Date.now(),
            author: 'Instructor',
            style: { color: '#0284c7', size: 1.5, opacity: 1 },
            tags: ['audio', 'voice-note'],
            label: 'Voice Note',
            audioDataUrl: String(reader.result),
            audioDuration: dur,
          });
        };
        reader.readAsDataURL(blob);
        stream.getTracks().forEach((t) => t.stop());
        setAudioRecordingAt(null);
      };
      rec.start();
      audioRecorderRef.current = rec;
    } catch {
      // Fallback: place an audio note placeholder pin if mic unavailable
      onCreateObject(activePage.id, {
        id: createId('audio'),
        type: 'audio',
        layer: 0,
        x,
        y,
        width: 196,
        height: 40,
        rotation: 0,
        createdAt: Date.now(),
        author: 'Instructor',
        style: { color: '#0284c7', size: 1.5, opacity: 1 },
        tags: ['audio'],
        label: 'Voice Note (No Mic)',
        audioDuration: 0,
      });
    }
  };

  // --- Pointer Down ---
  const handlePointerDown = (e: React.PointerEvent) => {
    const rect = containerRef.current?.getBoundingClientRect();

    // Track touch pointers for two-finger pinch-to-zoom & pan (always allowed even with palm rejection on)
    if (e.pointerType === 'touch' && rect) {
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      activeTouchPointersRef.current.set(e.pointerId, { x: sx, y: sy });
      try {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      } catch {
        // Synthetic pointer events may not support capture
      }

      if (activeTouchPointersRef.current.size >= 2) {
        // Cancel any accidental single-finger stroke or hold timer right before the 2nd finger touched down
        clearInkHold();
        setDraftObject(null);
        lassoPointsRef.current = [];
        setLassoPoints([]);

        const entries = Array.from(activeTouchPointersRef.current.entries());
        const [id1, p1] = entries[0];
        const [id2, p2] = entries[1];
        pinchStartRef.current = {
          viewport: { ...viewportRef.current },
          p1: { ...p1 },
          p2: { ...p2 },
          ids: [id1, id2],
        };
        interactionRef.current.mode = 'pinch';
        return;
      }
    }

    if (palmRejection && e.pointerType === 'touch') return;
    const pos = getLocalWorldPos(e.clientX, e.clientY);
    let effectiveTool: ToolId = activeToolRef.current;

    // Stylus hardware eraser tail tip (button === 5 / buttons & 32)
    if (e.pointerType === 'pen' && (e.button === 5 || (e.buttons & 32) !== 0)) {
      if (!stylusTailActiveRef.current) {
        stylusTailActiveRef.current = true;
        if (activeToolRef.current !== 'eraser') {
          stylusPrevToolRef.current = activeToolRef.current;
          onSelectTool('eraser');
          onStylusToolToggle?.('eraser');
        }
      }
      effectiveTool = 'eraser';
    }

    // Stylus barrel/side button (button === 2 / buttons & 2) -> Pen ↔ Eraser
    if (e.pointerType === 'pen' && (e.button === 2 || (e.buttons & 2) !== 0)) {
      e.preventDefault();
      if (!stylusBarrelDownRef.current) {
        stylusBarrelDownRef.current = true;
        if (stylusButtonModeRef.current === 'toggle') {
          effectiveTool = toggleStylusPenEraser();
        } else {
          if (activeToolRef.current !== 'eraser') {
            stylusPrevToolRef.current = activeToolRef.current;
            onSelectTool('eraser');
            onStylusToolToggle?.('eraser');
          }
          effectiveTool = 'eraser';
        }
      } else if (stylusButtonModeRef.current === 'hold') {
        effectiveTool = 'eraser';
      }
    }

    if (pos.screenX !== undefined && pos.screenY !== undefined) {
      updateLiveCursorOverlay(pos.screenX, pos.screenY, pos.x, pos.y, true, true, e.pointerType, effectiveTool);
    }

    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Synthetic pointer events may not support capture
    }

    // Pan with hand tool, Spacebar, or middle mouse button
    if (effectiveTool === 'hand' || spacePressed || e.button === 1) {
      interactionRef.current = {
        mode: 'pan',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startWorldX: pos.x,
        startWorldY: pos.y,
        origViewportX: viewport.x,
        origViewportY: viewport.y,
      };
      return;
    }

    if (effectiveTool === 'laser') {
      interactionRef.current.mode = 'laser';
      laserTrailRef.current.push({ x: pos.x, y: pos.y, time: performance.now() });
      renderActiveCanvas();
      return;
    }

    if (frozenForStudent) return;

    // Select tool
    if (effectiveTool === 'select') {
      // Check resize handle on currently selected object first
      if (selectedIds.length === 1) {
        const selObj = activePage.objects.find((o) => o.id === selectedIds[0]);
        if (selObj && !selObj.locked) {
          const b = getObjectBounds(selObj);
          const distHandle = Math.hypot(pos.x - (b.maxX + 4), pos.y - (b.maxY + 4));
          if (distHandle <= 14 / viewport.zoom) {
            interactionRef.current = {
              mode: 'resize-obj',
              startScreenX: e.clientX,
              startScreenY: e.clientY,
              startWorldX: pos.x,
              startWorldY: pos.y,
              origViewportX: viewport.x,
              origViewportY: viewport.y,
              resizeTargetId: selObj.id,
              dragStartObjects: new Map([[selObj.id, { ...selObj }]]),
            };
            return;
          }
        }
      }

      // Hit test top-most object
      const sortedTopDown = [...activePage.objects].sort((a, b) => b.layer - a.layer);
      const hit = sortedTopDown.find((o) => isPointInsideObject(pos.x, pos.y, o, 8 / viewport.zoom));
      if (hit) {
        // Trigger interactive bookmarks/audio/links on direct click when not dragging
        if (hit.type === 'bookmark' && hit.targetPageId) {
          onSelectPage(hit.targetPageId);
          return;
        }
        if (hit.type === 'audio' && hit.audioDataUrl) {
          const audio = new Audio(hit.audioDataUrl);
          void audio.play();
        }

        const nextSelected = e.shiftKey
          ? selectedIds.includes(hit.id)
            ? selectedIds.filter((id) => id !== hit.id)
            : [...selectedIds, hit.id]
          : selectedIds.includes(hit.id)
            ? selectedIds
            : [hit.id];
        onSelectIds(nextSelected);

        if (!hit.locked) {
          const map = new Map<string, BoardObject>();
          for (const id of nextSelected) {
            const obj = activePage.objects.find((o) => o.id === id);
            if (obj && !obj.locked) map.set(id, { ...obj, points: obj.points ? obj.points.map((p) => [...p] as [number, number, number?]) : undefined });
          }
          interactionRef.current = {
            mode: 'drag-obj',
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            startWorldX: pos.x,
            startWorldY: pos.y,
            origViewportX: viewport.x,
            origViewportY: viewport.y,
            dragStartObjects: map,
          };
        }
      } else {
        onSelectIds([]);
      }
      return;
    }

    // Lasso select
    if (activeTool === 'lasso') {
      interactionRef.current.mode = 'lasso';
      lassoPointsRef.current = [[pos.x, pos.y]];
      setLassoPoints([[pos.x, pos.y]]);
      return;
    }

    // Object Eraser (also triggered directly by stylus barrel/tail button)
    if (effectiveTool === 'eraser') {
      const sortedTopDown = [...activePage.objects].sort((a, b) => b.layer - a.layer);
      const hit = sortedTopDown.find((o) => !o.locked && isPointInsideObject(pos.x, pos.y, o, 10 / viewport.zoom));
      if (hit) {
        onDeleteObjects(activePage.id, [hit.id]);
      }
      interactionRef.current.mode = 'draw';
      return;
    }

    // Multi-point click tools: polygon, polylength, area
    if (activeTool === 'polygon' || activeTool === 'measure_polylength' || activeTool === 'measure_area') {
      if (e.detail >= 2 && multiPoints.length >= 2) {
        // Double-click finishes multi-point shape/measurement
        const finalPts = [...multiPoints];
        const b = getPointsBounds(finalPts);
        const typeMap = {
          polygon: 'polygon' as const,
          measure_polylength: 'measurement_polylength' as const,
          measure_area: 'measurement_area' as const,
        };
        const created = recalcMeasurementObject(
          {
            id: createId(typeMap[activeTool]),
            type: typeMap[activeTool],
            layer: 0,
            x: b.minX,
            y: b.minY,
            width: b.width,
            height: b.height,
            rotation: 0,
            createdAt: Date.now(),
            author: 'Instructor',
            style: {
              color: strokeColor,
              fillColor: activeTool === 'measure_area' ? 'rgba(5,150,105,0.14)' : fillColor,
              size: strokeSize,
              opacity: strokeOpacity,
              lineStyle,
            },
            tags: activeTool === 'polygon' ? ['geometry'] : ['takeoff'],
            label: activeTool === 'measure_area' ? 'Area Takeoff' : activeTool === 'measure_polylength' ? 'Polylength Takeoff' : 'Polygon',
            points: finalPts,
          },
          activePage.scale
        );
        onCreateObject(activePage.id, created);
        setMultiPoints([]);
        return;
      }
      setMultiPoints((prev) => [...prev, [pos.x, pos.y]]);
      return;
    }

    // Inline prompt insert tools
    if (
      activeTool === 'text' ||
      activeTool === 'sticky' ||
      activeTool === 'callout' ||
      activeTool === 'hyperlink' ||
      activeTool === 'bookmark'
    ) {
      setInlinePrompt({
        type: activeTool,
        x: pos.x,
        y: pos.y,
        value: '',
        urlValue: activeTool === 'hyperlink' ? 'https://' : undefined,
        targetPageId: activeTool === 'bookmark' ? pages[0]?.id : undefined,
      });
      return;
    }

    if (activeTool === 'audio') {
      void toggleInlineAudioCapture(pos.x, pos.y);
      return;
    }

    // 2-Point Scale Calibrator
    if (activeTool === 'measure_calibrate') {
      interactionRef.current = {
        mode: 'calibrate',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startWorldX: pos.x,
        startWorldY: pos.y,
        origViewportX: viewport.x,
        origViewportY: viewport.y,
      };
      setDraftObject({
        id: 'draft_cal',
        type: 'measurement_length',
        layer: 99,
        x: pos.x,
        y: pos.y,
        width: 0,
        height: 0,
        rotation: 0,
        createdAt: Date.now(),
        style: { color: '#7c3aed', size: 2.5, opacity: 1, lineStyle: 'dashed' },
        tags: [],
        points: [
          [pos.x, pos.y],
          [pos.x, pos.y],
        ],
      });
      return;
    }

    // Freehand Ink / Calligraphy / Highlighter / Signature
    if (
      effectiveTool === 'pen' ||
      effectiveTool === 'calligraphy' ||
      effectiveTool === 'highlighter' ||
      effectiveTool === 'signature'
    ) {
      clearInkHold();
      const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5;
      const objType =
        effectiveTool === 'pen'
          ? 'freehand'
          : effectiveTool === 'calligraphy'
            ? 'calligraphy'
            : effectiveTool === 'highlighter'
              ? 'highlighter'
              : 'signature';
      interactionRef.current = {
        mode: 'draw',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        startWorldX: pos.x,
        startWorldY: pos.y,
        origViewportX: viewport.x,
        origViewportY: viewport.y,
      };
      setDraftObject({
        id: createId(objType),
        type: objType,
        layer: objType === 'highlighter' ? 1 : 0,
        x: pos.x,
        y: pos.y,
        width: 1,
        height: 1,
        rotation: 0,
        createdAt: Date.now(),
        author: 'Instructor',
        style: {
          color: effectiveTool === 'highlighter' ? (strokeColor === '#0f172a' ? '#fde047' : strokeColor) : strokeColor,
          size: effectiveTool === 'highlighter' ? Math.max(16, strokeSize * 4) : strokeSize,
          opacity: effectiveTool === 'highlighter' ? 0.5 : strokeOpacity,
          behindText: effectiveTool === 'highlighter',
        },
        tags: effectiveTool === 'signature' ? ['signature'] : [objType],
        label: effectiveTool === 'signature' ? 'Handwritten Signature' : undefined,
        points: [[pos.x, pos.y, pressure]],
      });
      return;
    }

    // Drag-to-create shapes & markups (line, arrow, rect, ellipse, cloud, underline, strikethrough, redaction, measure_length)
    interactionRef.current = {
      mode: 'shape',
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      startWorldX: pos.x,
      startWorldY: pos.y,
      origViewportX: viewport.x,
      origViewportY: viewport.y,
    };

    const shapeType = activeTool as BoardObject['type'];
    setDraftObject({
      id: createId(shapeType),
      type: shapeType,
      layer: 0,
      x: pos.x,
      y: pos.y,
      width: 0,
      height: 0,
      rotation: 0,
      createdAt: Date.now(),
      author: 'Instructor',
      style: {
        color: activeTool === 'redaction' ? '#09090b' : activeTool === 'cloud' ? '#dc2626' : strokeColor,
        fillColor: activeTool === 'redaction' ? '#09090b' : fillColor,
        size: activeTool === 'underline' || activeTool === 'strikethrough' ? Math.max(2.5, strokeSize) : strokeSize,
        opacity: strokeOpacity,
        lineStyle,
      },
      tags: activeTool === 'measure_length' ? ['takeoff'] : activeTool === 'cloud' ? ['revision'] : [],
      label:
        activeTool === 'measure_length'
          ? 'Linear Measurement'
          : activeTool === 'cloud'
            ? 'Revision Cloud'
            : activeTool === 'redaction'
              ? 'Redaction'
              : undefined,
      points:
        ['line', 'arrow', 'underline', 'strikethrough', 'measure_length'].includes(activeTool)
          ? [
              [pos.x, pos.y],
              [pos.x, pos.y],
            ]
          : undefined,
    });
  };

  // --- Pointer Move ---
  const handlePointerMove = (e: React.PointerEvent) => {
    if (e.pointerType === 'touch' && activeTouchPointersRef.current.has(e.pointerId)) {
      const rect = containerRef.current?.getBoundingClientRect();
      if (rect) {
        activeTouchPointersRef.current.set(e.pointerId, {
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
      }
      if (interactionRef.current.mode === 'pinch' && pinchStartRef.current) {
        const [id1, id2] = pinchStartRef.current.ids;
        const curr1 = activeTouchPointersRef.current.get(id1);
        const curr2 = activeTouchPointersRef.current.get(id2);
        if (curr1 && curr2) {
          const nextVp = computePinchZoomViewport(
            pinchStartRef.current.viewport,
            pinchStartRef.current.p1,
            pinchStartRef.current.p2,
            curr1,
            curr2
          );
          onViewportChange(nextVp);
        }
        return;
      }
    }

    if (interactionRef.current.mode === 'pinch') return;
    if (palmRejection && e.pointerType === 'touch') return;
    const pos = getLocalWorldPos(e.clientX, e.clientY);
    cursorWorldRef.current = { x: pos.x, y: pos.y };

    // Handle stylus barrel button pressed/released during hover on tablets (S-Pen, Wacom, Surface)
    if (e.pointerType === 'pen') {
      const barrelPressed = (e.buttons & 2) !== 0;
      const tailPressed = (e.buttons & 32) !== 0;
      if (tailPressed && !stylusTailActiveRef.current) {
        stylusTailActiveRef.current = true;
        if (activeToolRef.current !== 'eraser') {
          stylusPrevToolRef.current = activeToolRef.current;
          onSelectTool('eraser');
          onStylusToolToggle?.('eraser');
        }
      } else if (!tailPressed && stylusTailActiveRef.current) {
        stylusTailActiveRef.current = false;
        onSelectTool(stylusPrevToolRef.current);
        onStylusToolToggle?.(stylusPrevToolRef.current);
      }

      if (barrelPressed && !stylusBarrelDownRef.current) {
        stylusBarrelDownRef.current = true;
        if (stylusButtonModeRef.current === 'toggle') {
          toggleStylusPenEraser();
        } else if (activeToolRef.current !== 'eraser') {
          stylusPrevToolRef.current = activeToolRef.current;
          onSelectTool('eraser');
          onStylusToolToggle?.('eraser');
        }
      } else if (!barrelPressed && stylusBarrelDownRef.current) {
        stylusBarrelDownRef.current = false;
        if (stylusButtonModeRef.current === 'hold' && !stylusTailActiveRef.current) {
          onSelectTool(stylusPrevToolRef.current);
          onStylusToolToggle?.(stylusPrevToolRef.current);
        }
      }
    }

    if (pos.screenX !== undefined && pos.screenY !== undefined) {
      updateLiveCursorOverlay(
        pos.screenX,
        pos.screenY,
        pos.x,
        pos.y,
        true,
        e.buttons !== 0,
        e.pointerType
      );
    }

    // Throttled remote cursor emission (50ms)
    const now = Date.now();
    if (onCursorMove && now - lastCursorEmitRef.current > 50) {
      lastCursorEmitRef.current = now;
      onCursorMove(pos.x, pos.y, activePage.id);
    }

    const inter = interactionRef.current;
    if (inter.mode === 'none') {
      if (multiPoints.length > 0) {
        scheduleActiveCanvasRender();
      }
      return;
    }

    if (inter.mode === 'pan') {
      onViewportChange({
        ...viewport,
        x: inter.origViewportX + (e.clientX - inter.startScreenX),
        y: inter.origViewportY + (e.clientY - inter.startScreenY),
      });
      return;
    }

    if (inter.mode === 'laser') {
      laserTrailRef.current.push({ x: pos.x, y: pos.y, time: performance.now() });
      renderActiveCanvas();
      return;
    }

    if (inter.mode === 'lasso') {
      lassoPointsRef.current.push([pos.x, pos.y]);
      scheduleActiveCanvasRender();
      return;
    }

    if (inter.mode === 'drag-obj' && inter.dragStartObjects) {
      const dx = pos.x - inter.startWorldX;
      const dy = pos.y - inter.startWorldY;
      for (const [id, orig] of inter.dragStartObjects.entries()) {
        const patch: Partial<BoardObject> = {
          x: orig.x + dx,
          y: orig.y + dy,
        };
        if (orig.points) {
          patch.points = orig.points.map((p) => [p[0] + dx, p[1] + dy, p[2]]);
        }
        if (orig.calloutAnchor) {
          patch.calloutAnchor = {
            x: orig.calloutAnchor.x + dx,
            y: orig.calloutAnchor.y + dy,
          };
        }
        onUpdateObject(activePage.id, id, patch, false);
      }
      return;
    }

    if (inter.mode === 'resize-obj' && inter.resizeTargetId && inter.dragStartObjects) {
      const orig = inter.dragStartObjects.get(inter.resizeTargetId);
      if (!orig) return;
      const dx = pos.x - inter.startWorldX;
      const dy = pos.y - inter.startWorldY;
      onUpdateObject(
        activePage.id,
        orig.id,
        {
          width: Math.max(24, orig.width + dx),
          height: Math.max(20, orig.height + dy),
        },
        false
      );
      return;
    }

    if (
      inter.mode === 'draw' &&
      !draftObjectRef.current &&
      (activeTool === 'eraser' ||
        stylusTailActiveRef.current ||
        (stylusBarrelDownRef.current && stylusButtonModeRef.current === 'hold'))
    ) {
      const hit = [...activePage.objects]
        .sort((a, b) => b.layer - a.layer)
        .find((o) => !o.locked && isPointInsideObject(pos.x, pos.y, o, 10 / viewport.zoom));
      if (hit) {
        onDeleteObjects(activePage.id, [hit.id]);
      }
      return;
    }

    if (inter.mode === 'ink-shape-hold' && inkHoldShapeRef.current) {
      const { object: resized, scalePercent } = resizeSnappedShapeFromPointer(
        inkHoldShapeRef.current.baseShape,
        inkHoldShapeRef.current.anchorWorld,
        { x: pos.x, y: pos.y },
        { shiftKey: e.shiftKey }
      );
      inkHoldShapeRef.current.scalePercent = scalePercent;
      setDraftObject(resized);
      setInkHoldCue((prev) =>
        prev
          ? { ...prev, scalePercent }
          : { label: resized.label || resized.type, type: resized.type, scalePercent }
      );
      return;
    }

    const currentDraft = draftObjectRef.current;
    if (inter.mode === 'draw' && currentDraft) {
      if (!currentDraft.points) {
        currentDraft.points = [];
      }
      // Use coalesced high-frequency stylus events for silky-smooth handwriting on tablets
      const coalesced =
        e.pointerType === 'pen' && typeof e.nativeEvent.getCoalescedEvents === 'function'
          ? e.nativeEvent.getCoalescedEvents()
          : [];
      if (coalesced.length > 0) {
        for (const ce of coalesced) {
          const cp = getLocalWorldPos(ce.clientX, ce.clientY);
          const pr = ce.pressure || e.pressure || 0.5;
          currentDraft.points.push([cp.x, cp.y, pr]);
        }
      } else {
        const pressure = e.pointerType === 'pen' ? e.pressure || 0.5 : 0.5;
        currentDraft.points.push([pos.x, pos.y, pressure]);
      }
      scheduleActiveCanvasRender();
      if (currentDraft.type === 'freehand' && inkToShapeEnabledRef.current) {
        scheduleInkHoldCheck(e.clientX, e.clientY, pos.x, pos.y);
      }
      return;
    }

    if (inter.mode === 'calibrate' && currentDraft) {
      const endPt: [number, number] = e.shiftKey
        ? snapPointToAngle([inter.startWorldX, inter.startWorldY], [pos.x, pos.y], 15)
        : [pos.x, pos.y];
      draftObjectRef.current = recalcMeasurementObject(
        {
          ...currentDraft,
          points: [[inter.startWorldX, inter.startWorldY], endPt],
        },
        activePage.scale
      );
      scheduleActiveCanvasRender();
      return;
    }

    if (inter.mode === 'shape' && currentDraft) {
      const isLineLike = ['line', 'arrow', 'underline', 'strikethrough', 'measurement_length'].includes(
        currentDraft.type
      );
      if (isLineLike) {
        const shouldSnap =
          e.shiftKey ||
          geometryKit.snapAngles && (currentDraft.type === 'line' || currentDraft.type === 'arrow' || currentDraft.type === 'measurement_length') && e.altKey;
        const endPt: [number, number] =
          currentDraft.type === 'underline' || currentDraft.type === 'strikethrough'
            ? [pos.x, inter.startWorldY]
            : shouldSnap
              ? snapPointToAngle([inter.startWorldX, inter.startWorldY], [pos.x, pos.y], 15)
              : [pos.x, pos.y];

        const nextObj: BoardObject = {
          ...currentDraft,
          x: Math.min(inter.startWorldX, endPt[0]),
          y: Math.min(inter.startWorldY, endPt[1]),
          width: Math.abs(endPt[0] - inter.startWorldX),
          height: Math.abs(endPt[1] - inter.startWorldY),
          points: [[inter.startWorldX, inter.startWorldY], endPt],
        };
        draftObjectRef.current =
          currentDraft.type === 'measurement_length'
            ? recalcMeasurementObject(nextObj, activePage.scale)
            : nextObj;
      } else {
        draftObjectRef.current = {
          ...currentDraft,
          x: Math.min(inter.startWorldX, pos.x),
          y: Math.min(inter.startWorldY, pos.y),
          width: Math.abs(pos.x - inter.startWorldX),
          height: Math.abs(pos.y - inter.startWorldY),
        };
      }
      scheduleActiveCanvasRender();
    }
  };

  // --- Pointer Up ---
  const handlePointerUp = (e?: React.PointerEvent) => {
    if (e && e.pointerType === 'touch') {
      activeTouchPointersRef.current.delete(e.pointerId);
      if (interactionRef.current.mode === 'pinch') {
        if (activeTouchPointersRef.current.size < 2) {
          pinchStartRef.current = null;
          interactionRef.current.mode = 'none';
        }
        setDraftObject(null);
        return;
      }
    }

    if (interactionRef.current.mode === 'pinch') {
      pinchStartRef.current = null;
      interactionRef.current.mode = 'none';
      setDraftObject(null);
      return;
    }

    if (e && e.pointerType === 'pen') {
      const pos = getLocalWorldPos(e.clientX, e.clientY);
      if ((e.buttons & 2) === 0 && stylusBarrelDownRef.current) {
        stylusBarrelDownRef.current = false;
        if (stylusButtonModeRef.current === 'hold' && !stylusTailActiveRef.current) {
          onSelectTool(stylusPrevToolRef.current);
          onStylusToolToggle?.(stylusPrevToolRef.current);
        }
      }
      if ((e.buttons & 32) === 0 && stylusTailActiveRef.current) {
        stylusTailActiveRef.current = false;
        onSelectTool(stylusPrevToolRef.current);
        onStylusToolToggle?.(stylusPrevToolRef.current);
      }
      if (pos.screenX !== undefined && pos.screenY !== undefined) {
        updateLiveCursorOverlay(pos.screenX, pos.screenY, pos.x, pos.y, true, false, e.pointerType);
      }
    } else if (e && e.pointerType === 'mouse') {
      const pos = getLocalWorldPos(e.clientX, e.clientY);
      if (pos.screenX !== undefined && pos.screenY !== undefined) {
        updateLiveCursorOverlay(pos.screenX, pos.screenY, pos.x, pos.y, true, false, e.pointerType);
      }
    }

    const inter = { ...interactionRef.current };
    interactionRef.current.mode = 'none';
    const activeDraft = draftObjectRef.current;
    clearInkHold();

    if (inter.mode === 'drag-obj' && inter.dragStartObjects) {
      // Commit final drag position to history
      const firstId = Array.from(inter.dragStartObjects.keys())[0];
      const current = activePage.objects.find((o) => o.id === firstId);
      if (current) {
        onUpdateObject(activePage.id, current.id, { x: current.x, y: current.y }, true);
      }
      return;
    }

    if (inter.mode === 'resize-obj' && inter.resizeTargetId) {
      const current = activePage.objects.find((o) => o.id === inter.resizeTargetId);
      if (current) {
        onUpdateObject(activePage.id, current.id, { width: current.width, height: current.height }, true);
      }
      return;
    }

    if (inter.mode === 'lasso') {
      const pts = lassoPointsRef.current;
      if (pts.length > 3) {
        const hitIds = activePage.objects
          .filter((o) => {
            const b = getObjectBounds(o);
            const cx = b.minX + b.width / 2;
            const cy = b.minY + b.height / 2;
            return isPointInPolygon(cx, cy, pts);
          })
          .map((o) => o.id);
        onSelectIds(hitIds);
      }
      lassoPointsRef.current = [];
      setLassoPoints([]);
      return;
    }

    if (inter.mode === 'calibrate' && activeDraft?.points && activeDraft.points.length >= 2) {
      const p1 = activeDraft.points[0];
      const p2 = activeDraft.points[1];
      if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) > 10) {
        setPendingCalibration({
          p1: [p1[0], p1[1]],
          p2: [p2[0], p2[1]],
          distanceInput: '10',
          unit: activePage.scale.unit === 'px' ? 'cm' : activePage.scale.unit,
        });
      }
      setDraftObject(null);
      return;
    }

    if ((inter.mode === 'draw' || inter.mode === 'ink-shape-hold' || inter.mode === 'shape') && activeDraft) {
      // Apply Ink-to-Shape Pro recognition if enabled on freehand pen and not already snapped during hold
      let finalObj: BoardObject = activeDraft;
      if (finalObj.type === 'freehand' && inkToShapeEnabled) {
        const snapped = buildSnappedShapeFromFreehand(finalObj);
        if (snapped) {
          finalObj = snapped;
        }
      }

      if (finalObj.points && finalObj.points.length >= 2) {
        const b = getPointsBounds(finalObj.points);
        finalObj = { ...finalObj, x: b.minX, y: b.minY, width: Math.max(4, b.width), height: Math.max(4, b.height) };
      }

      const validSize =
        (finalObj.points && finalObj.points.length >= 2) || finalObj.width > 5 || finalObj.height > 5;
      if (validSize) {
        onCreateObject(activePage.id, finalObj);
      }
      setDraftObject(null);
    }
  };

  const commitInlinePrompt = () => {
    if (!inlinePrompt || !inlinePrompt.value.trim()) {
      setInlinePrompt(null);
      return;
    }
    const { type, x, y, value, urlValue, targetPageId } = inlinePrompt;
    const obj: BoardObject = {
      id: createId(type),
      type,
      layer: 0,
      x,
      y,
      width: type === 'sticky' ? 230 : type === 'callout' ? 260 : type === 'hyperlink' || type === 'bookmark' ? 220 : 320,
      height: type === 'sticky' ? 140 : type === 'callout' ? 76 : type === 'hyperlink' || type === 'bookmark' ? 40 : 40,
      rotation: 0,
      createdAt: Date.now(),
      author: 'Instructor',
      style: {
        color: type === 'callout' ? '#d97706' : type === 'hyperlink' ? '#2563eb' : strokeColor,
        fillColor: type === 'sticky' ? '#fef9c3' : type === 'callout' ? '#fffbeb' : undefined,
        size: 1.5,
        opacity: 1,
        fontSize,
      },
      tags: [type],
      label: value.slice(0, 40),
      text: value.trim(),
      url: urlValue?.trim(),
      targetPageId,
      calloutAnchor: type === 'callout' ? { x: x + 130, y: y - 48 } : undefined,
    };
    onCreateObject(activePage.id, obj);
    setInlinePrompt(null);
  };

  const fitToScreen = useCallback(() => {
    const leftPad = toolbarDock === 'left' ? 76 : 28;
    const rightPad = 28;
    const topPad = 20;
    const bottomPad = 56;
    const availW = Math.max(120, containerSize.width - leftPad - rightPad);
    const availH = Math.max(120, containerSize.height - topPad - bottomPad);
    const zx = availW / activePage.width;
    const zy = availH / activePage.height;
    const z = Math.max(0.25, Math.min(1.25, Number(Math.min(zx, zy).toFixed(2))));
    onViewportChange({
      x: Math.round(leftPad + (availW - activePage.width * z) / 2),
      y: Math.round(topPad + (availH - activePage.height * z) / 2),
      zoom: z,
    });
  }, [activePage.height, activePage.width, containerSize.height, containerSize.width, onViewportChange, toolbarDock]);

  // Auto-fit once after initial container measurement and whenever page dimensions change
  useEffect(() => {
    if (!containerMeasuredRef.current) return;
    const key = `${activePage.width}x${activePage.height}`;
    if (autoFittedKeyRef.current === key) return;
    autoFittedKeyRef.current = key;
    fitToScreen();
  }, [activePage.width, activePage.height, containerSize.width, containerSize.height, fitToScreen]);

  // Single selected object for floating action strip
  const singleSelected =
    selectedIds.length === 1
      ? activePage.objects.find((o) => o.id === selectedIds[0]) || null
      : null;

  const activeEntryOffset = (pageLayout.find((e) => e.page.id === activePage.id)?.offsetY || 0);

  // Memoize Mini-Map object geometry so panning/zooming only moves the viewport rect
  const miniMapRects = useMemo(
    () =>
      activePage.objects.map((o) => {
        const b = getObjectBounds(o);
        return {
          id: o.id,
          x: b.minX,
          y: b.minY,
          width: Math.max(12, b.width),
          height: Math.max(10, b.height),
          fill: o.style.color || '#2563eb',
        };
      }),
    [activePage.objects]
  );

  return (
    <div
      ref={containerRef}
      data-testid="whiteboard-stage"
      data-active-tool={activeTool}
      data-object-count={activePage.objects.length}
      data-viewport-x={Math.round(viewport.x)}
      data-viewport-y={Math.round(viewport.y)}
      data-viewport-zoom={viewport.zoom.toFixed(3)}
      data-ink-hold-active={inkHoldCue ? 'true' : 'false'}
      data-ink-hold-shape={inkHoldCue ? inkHoldCue.type : ''}
      data-ink-hold-scale={inkHoldCue ? String(inkHoldCue.scalePercent) : ''}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          onDropFiles(e.dataTransfer.files);
        }
      }}
      className={`relative flex-1 h-full overflow-hidden ${
        themeMode === 'invert' ? 'canvas-invert-surface' : ''
      } ${
        activeTool === 'hand' || spacePressed
          ? 'cursor-grab active:cursor-grabbing'
          : activeTool === 'select'
            ? 'cursor-default'
            : activeTool === 'eraser'
              ? 'cursor-cell'
              : 'cursor-crosshair'
      }`}
    >
      {/* Layer 1–3 Static Vector Canvas */}
      <canvas
        ref={staticCanvasRef}
        data-testid="whiteboard-static-canvas"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* Crisp KaTeX & Interactive Hyperlink DOM Overlay synced with viewport transform */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden z-10">
        {pageLayout.map(({ page, offsetY }) => {
          const visibleObjects =
            replayLimit !== null && page.id === activePage.id
              ? page.objects.slice(0, replayLimit)
              : page.objects;
          return visibleObjects
            .filter((o) => o.type === 'math' || o.type === 'hyperlink')
            .map((obj) => {
              const left = obj.x * viewport.zoom + viewport.x;
              const top = (obj.y + offsetY) * viewport.zoom + viewport.y;
              const width = obj.width * viewport.zoom;
              const height = obj.height * viewport.zoom;

              if (obj.type === 'math' && obj.latex) {
                const html = renderKatexCached(obj.latex);
                return (
                  <div
                    key={obj.id}
                    style={{
                      left,
                      top,
                      width,
                      height,
                      fontSize: `${Math.max(10, (obj.style.fontSize || 18) * viewport.zoom * 0.9)}px`,
                    }}
                    className={`absolute flex items-center justify-center px-3 overflow-hidden ${
                      page.background === 'chalkboard' || themeMode === 'dark'
                        ? 'text-slate-100'
                        : 'text-slate-900'
                    }`}
                    dangerouslySetInnerHTML={{ __html: html }}
                  />
                );
              }

              if (obj.type === 'hyperlink' && obj.url && activeTool === 'select') {
                return (
                  <a
                    key={obj.id}
                    href={obj.url}
                    target="_blank"
                    rel="noreferrer"
                    style={{ left, top, width, height }}
                    title={`Open ${obj.url}`}
                    className="pointer-events-auto absolute opacity-0 hover:opacity-20 bg-blue-500 rounded-md"
                  >
                    {obj.text || obj.url}
                  </a>
                );
              }
              return null;
            });
        })}
      </div>

      {/* Layer 4 Active Interactive Canvas */}
      <canvas
        ref={activeCanvasRef}
        data-testid="whiteboard-active-canvas"
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          if (liveCursorRef?.current) {
            liveCursorRef.current.visible = false;
          }
          if (liveCursorDomRef.current) {
            liveCursorDomRef.current.style.opacity = '0';
          }
        }}
        className="absolute inset-0 w-full h-full z-10 touch-none"
      />

      {/* Hardware-accelerated live cursor / pen-nib tracker (zero React re-renders) */}
      <div
        ref={liveCursorDomRef}
        aria-hidden="true"
        style={{
          opacity: 0,
          left: 0,
          top: 0,
          transform: 'translate3d(-999px, -999px, 0)',
          willChange: 'transform, opacity',
        }}
        className="pointer-events-none absolute z-20 -ml-2 -mt-2 transition-opacity duration-75"
      >
        <div
          className={`flex items-center justify-center rounded-full border-2 shadow-sm ${
            activeTool === 'eraser'
              ? 'w-6 h-6 -ml-1 -mt-1 border-dashed border-red-500 bg-white/40'
              : activeTool === 'laser'
                ? 'w-4 h-4 border-white bg-red-500 shadow-[0_0_12px_rgba(239,68,68,0.85)]'
                : 'w-4 h-4 border-white'
          }`}
          style={
            activeTool === 'eraser' || activeTool === 'laser'
              ? undefined
              : {
                  backgroundColor: strokeColor === '#ffffff' ? '#2563eb' : strokeColor,
                  boxShadow: '0 0 0 1px rgba(15,23,42,0.35), 0 2px 6px rgba(15,23,42,0.2)',
                }
          }
        />
      </div>

      {/* Remote Collaborator Cursors */}
      <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
        {remoteParticipants
          .filter((p) => p.id !== selfClientId && p.cursor && p.cursor.pageId === activePage.id)
          .map((p) => {
            const sx = (p.cursor!.x) * viewport.zoom + viewport.x;
            const sy = (p.cursor!.y + activeEntryOffset) * viewport.zoom + viewport.y;
            return (
              <div
                key={p.id}
                style={{ left: sx, top: sy }}
                className="absolute -translate-x-1 -translate-y-1 transition-transform duration-75"
              >
                <div
                  style={{ backgroundColor: p.color }}
                  className="w-2.5 h-2.5 rounded-full border border-white shadow"
                />
                <span
                  style={{ backgroundColor: p.color }}
                  className="ml-2 mt-0.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-medium text-white shadow whitespace-nowrap"
                >
                  {p.name}
                </span>
              </div>
            );
          })}
      </div>

      {/* Virtual Geometry Kit (Ruler, Protractor, Set Square, Compass) */}
      <GeometryKitOverlay
        kit={geometryKit}
        viewport={{ ...viewport, y: viewport.y + activeEntryOffset * viewport.zoom }}
        onChange={onGeometryKitChange}
        onTraceRulerLine={(x1, y1, x2, y2) => {
          onCreateObject(activePage.id, {
            id: createId('line'),
            type: 'line',
            layer: 0,
            x: Math.min(x1, x2),
            y: Math.min(y1, y2),
            width: Math.abs(x2 - x1),
            height: Math.abs(y2 - y1),
            rotation: 0,
            createdAt: Date.now(),
            author: 'Geometry Kit',
            style: { color: strokeColor, size: strokeSize, opacity: strokeOpacity, lineStyle },
            tags: ['geometry', 'ruler'],
            label: 'Ruler Traced Line',
            points: [
              [x1, y1],
              [x2, y2],
            ],
          });
        }}
        onTraceCompassArc={(cx, cy, radius) => {
          onCreateObject(activePage.id, {
            id: createId('ellipse'),
            type: 'ellipse',
            layer: 0,
            x: cx - radius,
            y: cy - radius,
            width: radius * 2,
            height: radius * 2,
            rotation: 0,
            createdAt: Date.now(),
            author: 'Geometry Kit',
            style: { color: strokeColor, fillColor: 'transparent', size: strokeSize, opacity: strokeOpacity, lineStyle },
            tags: ['geometry', 'compass'],
            label: `Compass Circle (r=${radius}px)`,
          });
        }}
      />

      {/* Presentation Curtain / Spotlight */}
      <CurtainSpotlightOverlay curtain={curtain} onChange={onCurtainChange} />

      {/* Selected Object Floating Action Strip (Z-order, Lock, Save to Library, Duplicate, Delete) */}
      {singleSelected && (() => {
        const b = getObjectBounds(singleSelected);
        const sx = Math.max(80, Math.min(containerSize.width - 280, b.minX * viewport.zoom + viewport.x));
        const sy = Math.max(12, (b.minY + activeEntryOffset) * viewport.zoom + viewport.y - 44);
        return (
          <div
            style={{ left: sx, top: sy }}
            className="absolute z-30 flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-1.5 py-1 shadow-lg backdrop-blur-sm"
          >
            <button
              type="button"
              title="Bring to front"
              aria-label="Bring object to front"
              onClick={() => onChangeZOrder(activePage.id, singleSelected.id, 'front')}
              className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowUpToLine className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Send to back"
              aria-label="Send object to back"
              onClick={() => onChangeZOrder(activePage.id, singleSelected.id, 'back')}
              className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowDownToLine className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title={singleSelected.locked ? 'Unlock object' : 'Lock object to background'}
              aria-label={singleSelected.locked ? 'Unlock object' : 'Lock object'}
              onClick={() => onUpdateObject(activePage.id, singleSelected.id, { locked: !singleSelected.locked }, true)}
              className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {singleSelected.locked ? <Unlock className="w-3.5 h-3.5 text-amber-600" /> : <Lock className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              title="Duplicate object"
              aria-label="Duplicate object"
              onClick={() => {
                const copy: BoardObject = {
                  ...singleSelected,
                  id: createId(singleSelected.type),
                  x: singleSelected.x + 24,
                  y: singleSelected.y + 24,
                  points: singleSelected.points?.map((p) => [p[0] + 24, p[1] + 24, p[2]]),
                  locked: false,
                  createdAt: Date.now(),
                };
                onCreateObject(activePage.id, copy);
                onSelectIds([copy.id]);
              }}
              className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Save to Markup Library"
              aria-label="Save selection to Markup Library"
              onClick={() => onSaveToLibrary(singleSelected)}
              className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Bookmark className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Delete object"
              aria-label="Delete selected object"
              onClick={() => {
                onDeleteObjects(activePage.id, [singleSelected.id]);
                onSelectIds([]);
              }}
              className="rounded p-1 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/50"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })()}

      {/* Multi-point helper hint */}
      {multiPoints.length > 0 && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-white/95 dark:bg-slate-900/95 px-3 py-1.5 text-xs text-slate-700 dark:text-slate-200 shadow-md">
          <span>Click to add vertices · Double-click or press Finish ({multiPoints.length} pts)</span>
          <button
            type="button"
            onClick={() => {
              if (multiPoints.length >= 2) {
                const b = getPointsBounds(multiPoints);
                const typeMap = {
                  polygon: 'polygon' as const,
                  measure_polylength: 'measurement_polylength' as const,
                  measure_area: 'measurement_area' as const,
                };
                const t = typeMap[activeTool as keyof typeof typeMap] || 'polygon';
                const created = recalcMeasurementObject(
                  {
                    id: createId(t),
                    type: t,
                    layer: 0,
                    x: b.minX,
                    y: b.minY,
                    width: b.width,
                    height: b.height,
                    rotation: 0,
                    createdAt: Date.now(),
                    author: 'Instructor',
                    style: {
                      color: strokeColor,
                      fillColor: t === 'measurement_area' ? 'rgba(5,150,105,0.14)' : fillColor,
                      size: strokeSize,
                      opacity: strokeOpacity,
                      lineStyle,
                    },
                    tags: t === 'polygon' ? ['geometry'] : ['takeoff'],
                    label: t === 'measurement_area' ? 'Area Takeoff' : t === 'measurement_polylength' ? 'Polylength Takeoff' : 'Polygon',
                    points: multiPoints,
                  },
                  activePage.scale
                );
                onCreateObject(activePage.id, created);
              }
              setMultiPoints([]);
            }}
            className="rounded bg-blue-600 px-2 py-0.5 text-white font-medium hover:bg-blue-700"
          >
            Finish
          </button>
          <button
            type="button"
            onClick={() => setMultiPoints([])}
            className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
          >
            Cancel
          </button>
        </div>
      )}

      {/* Inline Audio Recording Indicator */}
      {audioRecordingAt && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 dark:bg-red-950 px-3 py-1.5 text-xs font-medium text-red-700 dark:text-red-200 shadow">
          <span>Recording inline voice note...</span>
          <button
            type="button"
            onClick={() => audioRecorderRef.current?.stop()}
            className="rounded bg-red-600 px-2 py-0.5 text-white font-semibold"
          >
            Stop &amp; Pin
          </button>
        </div>
      )}

      {/* Inline Text / Sticky / Callout / Hyperlink / Bookmark Composer */}
      {inlinePrompt && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Add ${inlinePrompt.type}`}
            className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xl"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
              Insert {inlinePrompt.type}
            </h3>
            <div className="mt-3 space-y-2.5">
              <div>
                <label htmlFor="inline-text-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {inlinePrompt.type === 'hyperlink' ? 'Link Label' : 'Content'}
                </label>
                <textarea
                  id="inline-text-input"
                  autoFocus
                  rows={inlinePrompt.type === 'sticky' || inlinePrompt.type === 'callout' ? 3 : 2}
                  value={inlinePrompt.value}
                  onChange={(e) => setInlinePrompt({ ...inlinePrompt, value: e.target.value })}
                  placeholder={
                    inlinePrompt.type === 'bookmark'
                      ? 'e.g. Jump to Summary Sheet'
                      : inlinePrompt.type === 'hyperlink'
                        ? 'e.g. Open Reference Formula Table'
                        : 'Type annotation text...'
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              {inlinePrompt.type === 'hyperlink' && (
                <div>
                  <label htmlFor="inline-url-input" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Destination URL
                  </label>
                  <input
                    id="inline-url-input"
                    type="url"
                    value={inlinePrompt.urlValue || ''}
                    onChange={(e) => setInlinePrompt({ ...inlinePrompt, urlValue: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                  />
                </div>
              )}

              {inlinePrompt.type === 'bookmark' && (
                <div>
                  <label htmlFor="inline-page-select" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Target Slide / Page
                  </label>
                  <select
                    id="inline-page-select"
                    value={inlinePrompt.targetPageId || ''}
                    onChange={(e) => setInlinePrompt({ ...inlinePrompt, targetPageId: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 text-sm text-slate-900 dark:text-slate-100"
                  >
                    {pages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInlinePrompt(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={commitInlinePrompt}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Place on Board
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 2-Point Scale Calibration Dialog */}
      {pendingCalibration && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/35 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Calibrate Page Scale"
            className="w-full max-w-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-4 shadow-xl"
          >
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Calibrate Reference Distance
            </h3>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Measured span:{' '}
              <span className="font-mono">
                {Math.hypot(
                  pendingCalibration.p2[0] - pendingCalibration.p1[0],
                  pendingCalibration.p2[1] - pendingCalibration.p1[1]
                ).toFixed(1)}{' '}
                px
              </span>
            </p>
            <div className="mt-3 flex gap-2">
              <input
                type="number"
                min="0.01"
                step="any"
                aria-label="Known real-world distance"
                value={pendingCalibration.distanceInput}
                onChange={(e) =>
                  setPendingCalibration({ ...pendingCalibration, distanceInput: e.target.value })
                }
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-sm font-mono text-slate-900 dark:text-slate-100"
              />
              <select
                aria-label="Calibration unit"
                value={pendingCalibration.unit}
                onChange={(e) =>
                  setPendingCalibration({
                    ...pendingCalibration,
                    unit: e.target.value as MeasurementUnit,
                  })
                }
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-sm text-slate-900 dark:text-slate-100"
              >
                <option value="cm">cm</option>
                <option value="mm">mm</option>
                <option value="m">m</option>
                <option value="in">in</option>
                <option value="ft">ft</option>
              </select>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingCalibration(null)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const val = parseFloat(pendingCalibration.distanceInput);
                  if (Number.isFinite(val) && val > 0) {
                    const nextScale = calibrateScaleFromTwoPoints(
                      pendingCalibration.p1,
                      pendingCalibration.p2,
                      val,
                      pendingCalibration.unit
                    );
                    onCalibrateScale(activePage.id, nextScale);
                  }
                  setPendingCalibration(null);
                }}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
              >
                Apply Scale
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Right Compact Mini-Map Navigator (responsive for tablet screens) */}
      {showMiniMap && (
        <div
          aria-label="Board Mini-Map Navigator"
          className="hidden sm:block absolute bottom-3 right-3 z-20 w-32 h-24 md:w-40 md:h-28 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-md backdrop-blur-sm"
        >
          <div className="relative w-full h-full rounded bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <svg
              viewBox={`0 0 ${activePage.width} ${activePage.height}`}
              className="w-full h-full"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const rx = ((e.clientX - rect.left) / rect.width) * activePage.width;
                const ry = ((e.clientY - rect.top) / rect.height) * activePage.height;
                onViewportChange({
                  ...viewport,
                  x: containerSize.width / 2 - rx * viewport.zoom,
                  y: containerSize.height / 2 - ry * viewport.zoom,
                });
              }}
            >
              {miniMapRects.map((r) => (
                <rect
                  key={r.id}
                  x={r.x}
                  y={r.y}
                  width={r.width}
                  height={r.height}
                  fill={r.fill}
                  opacity={0.55}
                />
              ))}
              <rect
                x={-viewport.x / viewport.zoom}
                y={-viewport.y / viewport.zoom}
                width={containerSize.width / viewport.zoom}
                height={containerSize.height / viewport.zoom}
                fill="rgba(37, 99, 235, 0.08)"
                stroke="#2563eb"
                strokeWidth={14}
              />
            </svg>
          </div>
        </div>
      )}

      {/* Bottom-Left Compact Zoom Bar (tablet touch-sized, cleanly offset from left ToolRail) */}
      <div
        className={`absolute bottom-3 z-20 flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-2 py-1 shadow-sm backdrop-blur-sm text-xs ${
          toolbarDock === 'left' ? 'left-[66px]' : 'left-3'
        }`}
      >
          <button
            type="button"
            aria-label="Zoom out"
            onClick={() =>
              onViewportChange({
                ...viewport,
                zoom: Math.max(0.25, Number((viewport.zoom - 0.15).toFixed(2))),
              })
            }
            className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="w-11 text-center font-mono tabular-nums text-slate-700 dark:text-slate-200">
            {Math.round(viewport.zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="Zoom in"
            onClick={() =>
              onViewportChange({
                ...viewport,
                zoom: Math.min(4, Number((viewport.zoom + 0.15).toFixed(2))),
              })
            }
            className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
          <button
            type="button"
            aria-label="Fit board to screen"
            onClick={fitToScreen}
            title="Fit page to screen"
            className="rounded p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            aria-label="Toggle mini-map"
            onClick={() => setShowMiniMap((v) => !v)}
            title="Toggle mini-map"
            className={`rounded p-1 ${
              showMiniMap
                ? 'bg-blue-50 dark:bg-blue-950 text-blue-600 dark:text-blue-400'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <MapIcon className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
          <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 px-1 flex items-center gap-1">
            <Layers className="w-3 h-3" />
            {activePage.scale.preset} ({activePage.scale.unit})
          </span>
          <div className="hidden sm:block w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5" />
          <span
            title="Current slide dimensions"
            className="hidden sm:inline font-mono text-[11px] text-slate-500 dark:text-slate-400 px-1 tabular-nums"
          >
            {activePage.width}&times;{activePage.height}
          </span>
        </div>
    </div>
  );
};
