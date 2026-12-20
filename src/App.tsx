import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  Download,
  Moon,
  Redo2,
  Sun,
  Undo2,
  X,
} from 'lucide-react';
import {
  BackgroundPattern,
  BoardObject,
  BoardSyncEvent,
  CurtainState,
  GeometryKitState,
  LineStyle,
  LiveCursorState,
  MarkupLibraryItem,
  PageScale,
  SidePanelTab,
  StylusButtonMode,
  ThemeMode,
  ToolbarDock,
  ToolId,
  ViewMode,
  ViewportState,
  WhiteboardDocument,
} from './types/whiteboard';
import {
  addObjectIdempotent,
  applySyncEvent,
  changeObjectZOrder,
  createId,
  createInitialHistory,
  createPageFromTemplate,
  createStarterDocument,
  deleteObjectsFromPage,
  deletePage,
  duplicatePage,
  getActivePage,
  HistoryStack,
  PageTemplateId,
  pushHistory,
  recalibratePageScale,
  redoHistory,
  reorderPages,
  resizeAllPages,
  resizePage,
  rotatePage,
  undoHistory,
  updateObjectInPage,
  updatePageInDoc,
} from './utils/boardState';
import { getObjectBounds } from './utils/geometryEngine';
import {
  loadCustomLibrary,
  loadDocumentOffline,
  saveCustomLibrary,
  saveDocumentOffline,
} from './utils/storage';
import {
  createImageBoardObject,
  importPdfFileAsPages,
  readFileAsDataUrl,
} from './utils/pdfAndExport';
import { useClassroomSocket } from './hooks/useClassroomSocket';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { ToolRail } from './components/ToolRail';
import { WhiteboardCanvas } from './components/WhiteboardCanvas';
import {
  RecordingHeaderBar,
  RecordingOverlays,
  RecordingStudioPanel,
} from './components/RecordingStudio';
import { useVideoRecorder } from './hooks/useVideoRecorder';

// Lazy-load secondary drawers & modals so initial page load on static hosting is super fast
const DocumentBuilderPanel = lazy(() =>
  import('./components/DocumentBuilderPanel').then((m) => ({ default: m.DocumentBuilderPanel }))
);
const AnnotationHistoryPanel = lazy(() =>
  import('./components/AnnotationHistoryPanel').then((m) => ({ default: m.AnnotationHistoryPanel }))
);
const StemStudioPanel = lazy(() =>
  import('./components/StemStudioPanel').then((m) => ({ default: m.StemStudioPanel }))
);
const MarkupLibraryPanel = lazy(() =>
  import('./components/MarkupLibraryPanel').then((m) => ({ default: m.MarkupLibraryPanel }))
);
const ClassroomPanel = lazy(() =>
  import('./components/ClassroomPanel').then((m) => ({ default: m.ClassroomPanel }))
);
const AIAssistantPanel = lazy(() =>
  import('./components/AIAssistantPanel').then((m) => ({ default: m.AIAssistantPanel }))
);
const ExportModal = lazy(() =>
  import('./components/ExportModal').then((m) => ({ default: m.ExportModal }))
);

const PanelFallback = () => (
  <div className="flex items-center justify-center h-full text-xs text-slate-400">
    Loading...
  </div>
);

function getInitialUrlParams() {
  const params = new URLSearchParams(window.location.search);
  return {
    room: (params.get('room') || 'STUDIO-101').toUpperCase(),
    role: params.get('role') === 'student' ? ('student' as const) : ('teacher' as const),
  };
}

export default function App() {
  const urlInit = useRef(getInitialUrlParams());

  // Document & Undo/Redo Stack (Offline-First IndexedDB autosaved)
  const [history, setHistory] = useState<HistoryStack>(() =>
    createInitialHistory(createStarterDocument())
  );
  const doc = history.present;
  const activePage = getActivePage(doc);

  // Workspace Appearance & Layout State
  const [themeMode, setThemeMode] = useState<ThemeMode>('light');
  const [viewMode, setViewMode] = useState<ViewMode>('slide');
  const [toolbarDock, setToolbarDock] = useState<ToolbarDock>('left');
  const [sidePanel, setSidePanel] = useState<SidePanelTab>(null);
  const [viewport, setViewport] = useState<ViewportState>({ x: 96, y: 24, zoom: 0.88 });

  // Active Drawing Tool & Properties
  const [activeTool, setActiveTool] = useState<ToolId>('pen');
  const [strokeColor, setStrokeColor] = useState('#2563eb');
  const [fillColor] = useState('transparent');
  const [strokeSize, setStrokeSize] = useState(3);
  const [strokeOpacity, setStrokeOpacity] = useState(1);
  const [lineStyle, setLineStyle] = useState<LineStyle>('solid');
  const [fontSize] = useState(16);
  const [inkToShape, setInkToShape] = useState(false);
  const [palmRejection, setPalmRejection] = useState(false);
  const [stylusButtonMode, setStylusButtonMode] = useState<StylusButtonMode>('toggle');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // STEM Virtual Geometry Kit & Presentation Curtain
  const [geometryKit, setGeometryKit] = useState<GeometryKitState>({
    ruler: { visible: false, x: 110, y: 240, angle: 0, length: 420 },
    protractor: { visible: false, x: 840, y: 310, angle: 0, radius: 130 },
    setSquare: { visible: false, x: 340, y: 260, angle: 0, size: 210 },
    compass: { visible: false, x: 640, y: 340, radius: 110, angle: 0 },
    snapAngles: true,
  });
  const [curtain, setCurtain] = useState<CurtainState>({
    enabled: false,
    mode: 'curtain',
    x: 420,
    y: 120,
    width: 440,
    height: 300,
  });

  // Custom Markup Library, Replay, Export Modal, Toast
  const [customLibrary, setCustomLibrary] = useState<MarkupLibraryItem[]>([]);
  const [replayLimit, setReplayLimit] = useState<number | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Classroom Session Info
  const [roomId, setRoomId] = useState(urlInit.current.room);
  const [userRole, setUserRole] = useState<'teacher' | 'student'>(urlInit.current.role);
  const canvasExportRef = useRef<HTMLCanvasElement | null>(null);
  const activeCanvasExportRef = useRef<HTMLCanvasElement | null>(null);
  const liveCursorRef = useRef<LiveCursorState | null>(null);
  const hydratedRef = useRef(false);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 2600);
  }, []);

  const getStaticCanvasElement = useCallback(() => canvasExportRef.current, []);
  const getActiveCanvasElement = useCallback(() => activeCanvasExportRef.current, []);

  const handleRecordingStarted = useCallback(() => {
    setSidePanel((curr) => (curr === 'record' ? null : curr));
  }, []);

  const handleRecordingStopped = useCallback(() => {
    setSidePanel('record');
  }, []);

  const recorder = useVideoRecorder({
    pages: doc.pages,
    activePage,
    viewMode,
    themeMode,
    viewport,
    replayLimit,
    getCanvasElement: getStaticCanvasElement,
    getActiveCanvasElement,
    liveCursorRef,
    onRecordingStarted: handleRecordingStarted,
    onRecordingStopped: handleRecordingStopped,
  });

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (themeMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [themeMode]);

  // Hydrate offline-first IndexedDB document & custom library on startup
  useEffect(() => {
    let active = true;
    Promise.all([loadDocumentOffline(), loadCustomLibrary()]).then(([savedDoc, savedLib]) => {
      if (!active) return;
      if (savedDoc) {
        setHistory(createInitialHistory(savedDoc));
      }
      if (savedLib.length > 0) {
        setCustomLibrary(savedLib);
      }
      hydratedRef.current = true;
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced autosave to IndexedDB whenever document changes
  useEffect(() => {
    if (!hydratedRef.current) return;
    const t = setTimeout(() => {
      void saveDocumentOffline(doc);
    }, 350);
    return () => clearTimeout(t);
  }, [doc]);

  // Real-time WebSocket classroom synchronization
  const handleRemoteBoardEvent = useCallback((event: BoardSyncEvent) => {
    setHistory((prev) => ({
      ...prev,
      present: applySyncEvent(prev.present, event),
    }));
  }, []);

  const handleRemoteViewportSync = useCallback((vp: ViewportState, remotePageId: string) => {
    setViewport(vp);
    setHistory((prev) => ({
      ...prev,
      present: { ...prev.present, activePageId: remotePageId },
    }));
  }, []);

  const {
    clientId,
    classroom,
    reactions,
    emitBoardEvent,
    emitCursor,
    emitViewportSync,
    updateClassroomControl,
    createPoll,
    votePoll,
    closePoll,
    updateTimer,
    sendReaction,
  } = useClassroomSocket({
    roomId,
    userName: userRole === 'teacher' ? 'Instructor' : 'Student',
    role: userRole,
    onRemoteBoardEvent: handleRemoteBoardEvent,
    onRemoteViewportSync: handleRemoteViewportSync,
  });

  // Broadcast viewport to students when Follow Me is active
  const handleViewportChange = useCallback(
    (nextVp: ViewportState) => {
      setViewport(nextVp);
      if (userRole === 'teacher' && classroom.followMe) {
        emitViewportSync(nextVp, activePage.id);
      }
    },
    [userRole, classroom.followMe, emitViewportSync, activePage.id]
  );

  // Global Keyboard Shortcuts (Undo/Redo + Quick Tools)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setHistory((prev) => (e.shiftKey ? redoHistory(prev) : undoHistory(prev)));
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        setHistory((prev) => redoHistory(prev));
        return;
      }
      if (e.altKey && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setSidePanel((curr) => (curr === 'record' ? null : 'record'));
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      switch (e.key.toLowerCase()) {
        case 'v':
          setActiveTool('select');
          break;
        case 'p':
          setActiveTool('pen');
          break;
        case 'h':
          setActiveTool('highlighter');
          break;
        case 'e':
          setActiveTool('eraser');
          break;
        case 'l':
          setActiveTool('line');
          break;
        case 'r':
          setActiveTool('rect');
          break;
        case 'o':
          setActiveTool('ellipse');
          break;
        case 't':
          setActiveTool('text');
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // --- Board Mutations (Undoable + Broadcast over WS) ---
  const commitDoc = useCallback((nextDoc: WhiteboardDocument) => {
    setHistory((prev) => pushHistory(prev, nextDoc));
  }, []);

  const handleCreateObject = useCallback(
    (pageId: string, obj: BoardObject) => {
      setHistory((prev) => pushHistory(prev, addObjectIdempotent(prev.present, pageId, obj)));
      emitBoardEvent({ type: 'object:created', pageId, object: obj });
    },
    [emitBoardEvent]
  );

  const handleUpdateObject = useCallback(
    (pageId: string, objectId: string, patch: Partial<BoardObject>, recordHistory = true) => {
      setHistory((prev) => {
        const nextDoc = updateObjectInPage(prev.present, pageId, objectId, patch);
        return recordHistory ? pushHistory(prev, nextDoc) : { ...prev, present: nextDoc };
      });
      if (recordHistory) {
        emitBoardEvent({ type: 'object:updated', pageId, objectId, patch });
      }
    },
    [emitBoardEvent]
  );

  const handleDeleteObjects = useCallback(
    (pageId: string, ids: string[]) => {
      setHistory((prev) => pushHistory(prev, deleteObjectsFromPage(prev.present, pageId, ids)));
      ids.forEach((id) => emitBoardEvent({ type: 'object:deleted', pageId, objectId: id }));
    },
    [emitBoardEvent]
  );

  const handleChangeZOrder = useCallback(
    (pageId: string, objectId: string, dir: 'front' | 'back') => {
      setHistory((prev) => pushHistory(prev, changeObjectZOrder(prev.present, pageId, objectId, dir)));
    },
    []
  );

  const handleCalibrateScale = useCallback(
    (pageId: string, scale: PageScale) => {
      setHistory((prev) => pushHistory(prev, recalibratePageScale(prev.present, pageId, scale)));
      showToast(`Page scale updated to ${scale.preset} (${scale.pixelsPerUnit.toFixed(1)} px/${scale.unit})`);
    },
    [showToast]
  );

  const handleResizePage = useCallback(
    (pageId: string, width: number, height: number) => {
      const next = resizePage(doc, pageId, width, height);
      commitDoc(next);
      showToast(`Page size set to ${width}×${height}`);
    },
    [doc, commitDoc, showToast]
  );

  const handleResizeAllPages = useCallback(
    (width: number, height: number) => {
      const next = resizeAllPages(doc, width, height);
      commitDoc(next);
      showToast(`All ${doc.pages.length} pages set to ${width}×${height}`);
    },
    [doc, commitDoc, showToast]
  );

  const handleChangeBackground = useCallback(
    (bg: BackgroundPattern) => {
      const next = updatePageInDoc(doc, activePage.id, (p) => ({ ...p, background: bg }));
      commitDoc(next);
    },
    [doc, activePage.id, commitDoc]
  );

  const handleSelectPage = useCallback((pageId: string) => {
    setHistory((prev) => ({
      ...prev,
      present: { ...prev.present, activePageId: pageId },
    }));
    setSelectedIds([]);
    setReplayLimit(null);
  }, []);

  const handleAddPageFromTemplate = useCallback(
    (template: PageTemplateId) => {
      const newPage = createPageFromTemplate(template, doc.pages.length + 1);
      const nextDoc: WhiteboardDocument = {
        ...doc,
        activePageId: newPage.id,
        pages: [...doc.pages, newPage],
      };
      commitDoc(nextDoc);
      emitBoardEvent({ type: 'doc:replaced', document: nextDoc });
      showToast(`Added "${newPage.title}"`);
    },
    [doc, commitDoc, emitBoardEvent, showToast]
  );

  const handleImportFiles = useCallback(
    async (files: FileList) => {
      setImporting(true);
      try {
        for (const file of Array.from(files)) {
          if (file.name.toLowerCase().endsWith('.json')) {
            const text = await file.text();
            const parsed = JSON.parse(text) as WhiteboardDocument;
            if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
              commitDoc(parsed);
              showToast(`Loaded board "${parsed.title}"`);
            }
          } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
            const importedPages = await importPdfFileAsPages(file);
            if (importedPages.length > 0) {
              const nextDoc: WhiteboardDocument = {
                ...doc,
                activePageId: importedPages[0].id,
                pages: [...doc.pages, ...importedPages],
              };
              commitDoc(nextDoc);
              showToast(`Imported ${importedPages.length} PDF page(s) for annotation`);
            }
          } else if (file.type.startsWith('image/')) {
            const dataUrl = await readFileAsDataUrl(file);
            const imgObj = createImageBoardObject(dataUrl, file.name, 140, 120, 440, 320);
            handleCreateObject(activePage.id, imgObj);
            showToast(`Placed image "${file.name}" on board`);
          }
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to import file');
      } finally {
        setImporting(false);
      }
    },
    [doc, activePage.id, commitDoc, handleCreateObject, showToast]
  );

  const handleSaveToLibrary = useCallback(
    (obj: BoardObject) => {
      const b = getObjectBounds(obj);
      const item: MarkupLibraryItem = {
        id: createId('lib'),
        title: obj.label || obj.text?.slice(0, 28) || `Saved ${obj.type}`,
        category: obj.type === 'signature' ? 'Signature' : 'Custom',
        tags: obj.tags.length ? obj.tags : [obj.type],
        type: obj.type,
        svgMarkup: obj.svgMarkup,
        text: obj.text,
        style: obj.style,
        width: Math.max(80, b.width),
        height: Math.max(40, b.height),
        points: obj.points,
      };
      setCustomLibrary((prev) => {
        const next = [item, ...prev];
        void saveCustomLibrary(next);
        return next;
      });
      showToast(`Saved "${item.title}" to Markup Library`);
    },
    [showToast]
  );

  const handleFocusObject = useCallback(
    (pageId: string, obj: BoardObject) => {
      handleSelectPage(pageId);
      setSelectedIds([obj.id]);
      const b = getObjectBounds(obj);
      const cx = b.minX + b.width / 2;
      const cy = b.minY + b.height / 2;
      setViewport((prev) => ({
        ...prev,
        x: Math.round(window.innerWidth * 0.42 - cx * prev.zoom),
        y: Math.round(window.innerHeight * 0.45 - cy * prev.zoom),
      }));
    },
    [handleSelectPage]
  );

  const cycleTheme = () => {
    setThemeMode((prev) => (prev === 'light' ? 'dark' : prev === 'dark' ? 'invert' : 'light'));
  };

  const activePageIdx = doc.pages.findIndex((p) => p.id === activePage.id);
  const frozenForStudent = userRole === 'student' && (classroom.frozen || !classroom.globalCanEdit);

  const NAV_PANELS: { id: Exclude<SidePanelTab, null>; label: string }[] = [
    { id: 'pages', label: 'Pages' },
    { id: 'history', label: 'History' },
    { id: 'stem', label: 'STEM' },
    { id: 'library', label: 'Library' },
    { id: 'classroom', label: 'Class' },
    { id: 'ai', label: 'AI' },
  ];

  return (
    <div className="flex flex-col h-screen w-screen overflow-hidden bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Clean, Calm 3-Zone Top Header Bar */}
      <header className="h-12 flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 shrink-0 z-30">
        {/* Zone 1: Brand + Compact Slide Stepper + Title (on wide screens) */}
        <div className="flex items-center gap-2.5 min-w-0 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <img src="/icon.svg" alt="" className="w-6 h-6 rounded-md" />
            <span className="font-display text-sm font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              Palakai
            </span>
          </div>

          <div className="hidden md:flex items-center gap-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 px-1 py-0.5 text-xs">
            <button
              type="button"
              aria-label="Previous slide"
              disabled={activePageIdx <= 0}
              onClick={() => handleSelectPage(doc.pages[activePageIdx - 1].id)}
              className="rounded p-0.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span className="font-mono tabular-nums text-[11px] px-1.5 text-slate-600 dark:text-slate-300">
              {activePageIdx + 1}/{doc.pages.length}
            </span>
            <button
              type="button"
              aria-label="Next slide"
              disabled={activePageIdx >= doc.pages.length - 1}
              onClick={() => handleSelectPage(doc.pages[activePageIdx + 1].id)}
              className="rounded p-0.5 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <input
            type="text"
            aria-label="Lesson document title"
            value={doc.title}
            onChange={(e) =>
              setHistory((prev) => ({
                ...prev,
                present: { ...prev.present, title: e.target.value },
              }))
            }
            className="hidden xl:block w-44 truncate rounded-md px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 bg-transparent hover:bg-slate-100 dark:hover:bg-slate-800 focus:bg-slate-100 dark:focus:bg-slate-800 focus:outline-none"
          />
        </div>

        {/* Zone 2: Unified Soft Segmented Workspace Tabs */}
        <nav
          aria-label="Workspace panels"
          className="flex items-center gap-0.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/80 p-1 min-w-0 overflow-x-auto"
        >
          {NAV_PANELS.map((tab) => {
            const active = sidePanel === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-expanded={active}
                onClick={() => setSidePanel((curr) => (curr === tab.id ? null : tab.id))}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Undo/Redo, Record, Theme & Export */}
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            disabled={history.past.length === 0}
            onClick={() => setHistory((prev) => undoHistory(prev))}
            className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            aria-label="Redo"
            title="Redo (Ctrl+Shift+Z)"
            disabled={history.future.length === 0}
            onClick={() => setHistory((prev) => redoHistory(prev))}
            className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            aria-label={`Switch display mode (current: ${themeMode})`}
            title={`Display mode: ${themeMode}`}
            onClick={cycleTheme}
            className="rounded-lg p-1.5 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {themeMode === 'light' ? (
              <Sun className="w-4 h-4" />
            ) : themeMode === 'dark' ? (
              <Moon className="w-4 h-4" />
            ) : (
              <Contrast className="w-4 h-4 text-blue-600" />
            )}
          </button>

          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 mx-0.5 hidden sm:block" />

          <RecordingHeaderBar
            recorder={recorder}
            panelOpen={sidePanel === 'record'}
            onTogglePanel={() => setSidePanel((curr) => (curr === 'record' ? null : 'record'))}
          />

          <div className="hidden lg:flex">
            <PWAInstallButton />
          </div>

          <button
            type="button"
            onClick={() => setExportOpen(true)}
            className="flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 shadow-xs"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
        </div>
      </header>

      {/* Contextual Property Bar + Dockable Tool Rail */}
      <ToolRail
        activeTool={activeTool}
        onSelectTool={setActiveTool}
        dock={toolbarDock}
        onChangeDock={setToolbarDock}
        strokeColor={strokeColor}
        onStrokeColorChange={setStrokeColor}
        strokeSize={strokeSize}
        onStrokeSizeChange={setStrokeSize}
        strokeOpacity={strokeOpacity}
        onStrokeOpacityChange={setStrokeOpacity}
        lineStyle={lineStyle}
        onLineStyleChange={setLineStyle}
        inkToShape={inkToShape}
        onToggleInkToShape={() =>
          setInkToShape((prev) => {
            const next = !prev;
            if (next) setActiveTool('pen');
            return next;
          })
        }
        palmRejection={palmRejection}
        onTogglePalmRejection={() => setPalmRejection((v) => !v)}
        stylusButtonMode={stylusButtonMode}
        onToggleStylusButtonMode={() => {
          setStylusButtonMode((prev) => {
            const next = prev === 'toggle' ? 'hold' : 'toggle';
            showToast(
              next === 'toggle'
                ? 'Stylus button: Click to toggle Pen ↔ Eraser'
                : 'Stylus button: Hold to erase, release for Pen'
            );
            return next;
          });
        }}
        pageScale={activePage.scale}
        onSelectScalePreset={(scale) => handleCalibrateScale(activePage.id, scale)}
        backgroundPattern={activePage.background}
        onChangeBackground={handleChangeBackground}
        curtainEnabled={curtain.enabled}
        onToggleCurtain={() => setCurtain((c) => ({ ...c, enabled: !c.enabled }))}
      />

      {/* Main Interactive Workspace: Multi-Layer Canvas + Collapsible Side Drawer */}
      <main className="relative flex flex-1 min-h-0 overflow-hidden">
        {frozenForStudent && (
          <div className="absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950 px-3 py-1 text-xs font-medium text-amber-800 dark:text-amber-200 shadow">
            Board is currently view-only / frozen by instructor
          </div>
        )}

        <WhiteboardCanvas
          pages={doc.pages}
          activePage={activePage}
          viewMode={viewMode}
          themeMode={themeMode}
          viewport={viewport}
          onViewportChange={handleViewportChange}
          activeTool={activeTool}
          strokeColor={strokeColor}
          fillColor={fillColor}
          strokeSize={strokeSize}
          strokeOpacity={strokeOpacity}
          lineStyle={lineStyle}
          fontSize={fontSize}
          inkToShapeEnabled={inkToShape}
          palmRejection={palmRejection}
          stylusButtonMode={stylusButtonMode}
          onSelectTool={setActiveTool}
          onStylusToolToggle={(nextTool) => {
            showToast(nextTool === 'eraser' ? 'Stylus: Eraser' : 'Stylus: Pen');
          }}
          liveCursorRef={liveCursorRef}
          frozenForStudent={frozenForStudent}
          selectedIds={selectedIds}
          onSelectIds={setSelectedIds}
          onCreateObject={handleCreateObject}
          onUpdateObject={handleUpdateObject}
          onDeleteObjects={handleDeleteObjects}
          onChangeZOrder={handleChangeZOrder}
          onCalibrateScale={handleCalibrateScale}
          onSelectPage={handleSelectPage}
          onSaveToLibrary={handleSaveToLibrary}
          onCursorMove={emitCursor}
          remoteParticipants={classroom.participants}
          selfClientId={clientId}
          geometryKit={geometryKit}
          onGeometryKitChange={setGeometryKit}
          curtain={curtain}
          onCurtainChange={setCurtain}
          replayLimit={replayLimit}
          canvasExportRef={canvasExportRef}
          activeCanvasExportRef={activeCanvasExportRef}
          onDropFiles={(files) => void handleImportFiles(files)}
          toolbarDock={toolbarDock}
        />

        {/* Floating Live Emoji Reactions Overlay */}
        {reactions.length > 0 && (
          <div className="pointer-events-none fixed bottom-16 right-6 z-40 flex flex-col gap-1.5">
            {reactions.map((rx) => (
              <div
                key={rx.id}
                className="flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 px-3 py-1 text-xs shadow-md"
              >
                <span className="text-base">{rx.emoji}</span>
                <span className="text-slate-600 dark:text-slate-300">{rx.senderName}</span>
              </div>
            ))}
          </div>
        )}

        {/* Collapsible Right Contextual Drawer */}
        {sidePanel && (
          <aside
            aria-label={`${sidePanel} panel`}
            className="w-80 sm:w-[340px] max-w-[92vw] h-full border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col shrink-0 z-20"
          >
            <div className="flex items-center justify-end px-2 pt-1.5">
              <button
                type="button"
                aria-label="Close side panel"
                onClick={() => setSidePanel(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-700 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <Suspense fallback={<PanelFallback />}>
              {sidePanel === 'pages' && (
                <DocumentBuilderPanel
                  pages={doc.pages}
                  activePageId={activePage.id}
                  viewMode={viewMode}
                  onChangeViewMode={setViewMode}
                  onSelectPage={handleSelectPage}
                  onAddPageFromTemplate={handleAddPageFromTemplate}
                  onResizePage={handleResizePage}
                  onResizeAllPages={handleResizeAllPages}
                  onDuplicatePage={(id) => commitDoc(duplicatePage(doc, id))}
                  onDeletePage={(id) => commitDoc(deletePage(doc, id))}
                  onRotatePage={(id) => commitDoc(rotatePage(doc, id, 90))}
                  onToggleCropPage={(id) =>
                    commitDoc(
                      updatePageInDoc(doc, id, (p) => ({
                        ...p,
                        cropInsets: p.cropInsets ? undefined : { top: 40, right: 40, bottom: 40, left: 40 },
                      }))
                    )
                  }
                  onReorderPage={(from, to) => commitDoc(reorderPages(doc, from, to))}
                  onImportFiles={(files) => void handleImportFiles(files)}
                  importing={importing}
                />
              )}

              {sidePanel === 'history' && (
                <AnnotationHistoryPanel
                  docTitle={doc.title}
                  pages={doc.pages}
                  activePage={activePage}
                  selectedIds={selectedIds}
                  onFocusObject={handleFocusObject}
                  onDeleteObject={(pageId, objId) => handleDeleteObjects(pageId, [objId])}
                />
              )}

              {sidePanel === 'stem' && (
                <StemStudioPanel
                  geometryKit={geometryKit}
                  onChangeGeometryKit={setGeometryKit}
                  onInsertObject={(obj) => {
                    handleCreateObject(activePage.id, obj);
                    showToast(`Inserted ${obj.label || obj.type} onto slide`);
                  }}
                />
              )}

              {sidePanel === 'library' && (
                <MarkupLibraryPanel
                  customItems={customLibrary}
                  onInsertLibraryItem={(obj) => {
                    handleCreateObject(activePage.id, obj);
                    showToast(`Placed "${obj.label}" on board`);
                  }}
                  onDeleteCustomItem={(id) => {
                    setCustomLibrary((prev) => {
                      const next = prev.filter((item) => item.id !== id);
                      void saveCustomLibrary(next);
                      return next;
                    });
                  }}
                  onImportCustomItems={(items) => {
                    setCustomLibrary((prev) => {
                      const next = [...items, ...prev];
                      void saveCustomLibrary(next);
                      return next;
                    });
                    showToast(`Imported ${items.length} library items`);
                  }}
                />
              )}

              {sidePanel === 'classroom' && (
                <ClassroomPanel
                  classroom={classroom}
                  selfClientId={clientId}
                  userRole={userRole}
                  onChangeRole={setUserRole}
                  onChangeRoomId={setRoomId}
                  onUpdateControl={updateClassroomControl}
                  onCreatePoll={createPoll}
                  onVotePoll={votePoll}
                  onClosePoll={closePoll}
                  onUpdateTimer={updateTimer}
                  onSendReaction={sendReaction}
                />
              )}

              {sidePanel === 'ai' && (
                <AIAssistantPanel
                  document={doc}
                  onInsertObject={(obj) => handleCreateObject(activePage.id, obj)}
                  getCanvasSnapshotBase64={() =>
                    canvasExportRef.current ? canvasExportRef.current.toDataURL('image/png') : null
                  }
                />
              )}

              {sidePanel === 'record' && (
                <RecordingStudioPanel
                  recorder={recorder}
                  docTitle={doc.title}
                  activePage={activePage}
                  onResizePage={handleResizePage}
                  onResizeAllPages={handleResizeAllPages}
                  totalObjects={activePage.objects.length}
                  replayLimit={replayLimit}
                  onSetReplayLimit={setReplayLimit}
                />
              )}
              </Suspense>
            </div>
          </aside>
        )}
      </main>

      {/* Brief countdown & optional draggable Webcam PiP Bubble */}
      <RecordingOverlays recorder={recorder} />

      {/* Multi-Format Export Modal (lazy-loaded on demand) */}
      {exportOpen && (
        <Suspense fallback={null}>
          <ExportModal
            open={exportOpen}
            onClose={() => setExportOpen(false)}
            document={doc}
            activePage={activePage}
            themeMode={themeMode}
            roomId={roomId}
          />
        </Suspense>
      )}

      {/* Offline Status & Transient Feedback Toast */}
      <OfflineIndicator />
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-900 dark:bg-slate-100 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-900 shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
