import React, { useEffect, useState } from 'react';
import {
  MousePointer2,
  Lasso,
  Hand,
  Pen,
  Feather,
  Highlighter,
  Eraser,
  Minus,
  MoveUpRight,
  Square,
  Circle,
  Pentagon,
  Type,
  MessageSquareText,
  Cloud,
  Underline,
  Strikethrough,
  ShieldAlert,
  StickyNote,
  Ruler,
  Waypoints,
  Scan,
  Crosshair,
  Signature,
  Link2,
  Bookmark,
  Mic,
  Sparkles,
  PanelLeft,
  PanelBottom,
  EyeOff,
  Eye,
  Compass,
  HandMetal,
  SlidersHorizontal,
  Shapes,
  MoreHorizontal,
  Palette,
} from 'lucide-react';
import {
  BackgroundPattern,
  LineStyle,
  PageScale,
  StylusButtonMode,
  ToolbarDock,
  ToolId,
} from '../types/whiteboard';
import { SCALE_PRESETS } from '../utils/geometryEngine';

interface ToolRailProps {
  activeTool: ToolId;
  onSelectTool: (tool: ToolId) => void;
  dock: ToolbarDock;
  onChangeDock: (dock: ToolbarDock) => void;
  strokeColor: string;
  onStrokeColorChange: (c: string) => void;
  strokeSize: number;
  onStrokeSizeChange: (s: number) => void;
  strokeOpacity: number;
  onStrokeOpacityChange: (o: number) => void;
  lineStyle: LineStyle;
  onLineStyleChange: (ls: LineStyle) => void;
  inkToShape: boolean;
  onToggleInkToShape: () => void;
  palmRejection: boolean;
  onTogglePalmRejection: () => void;
  stylusButtonMode: StylusButtonMode;
  onToggleStylusButtonMode: () => void;
  pageScale: PageScale;
  onSelectScalePreset: (scale: PageScale) => void;
  backgroundPattern: BackgroundPattern;
  onChangeBackground: (bg: BackgroundPattern) => void;
  curtainEnabled: boolean;
  onToggleCurtain: () => void;
}

const PRIMARY_SWATCHES = ['#0f172a', '#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed'];
const EXTRA_SWATCHES = ['#0284c7', '#db2777', '#fde047', '#64748b', '#ffffff'];

type ToolItem = { id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> };

const SHAPE_TOOLS: ToolItem[] = [
  { id: 'line', label: 'Line (L)', icon: Minus },
  { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
  { id: 'rect', label: 'Rectangle (R)', icon: Square },
  { id: 'ellipse', label: 'Circle / Ellipse (O)', icon: Circle },
  { id: 'polygon', label: 'Polygon', icon: Pentagon },
];

const TEXT_NOTE_TOOLS: ToolItem[] = [
  { id: 'text', label: 'Text Box (T)', icon: Type },
  { id: 'sticky', label: 'Sticky Note', icon: StickyNote },
  { id: 'callout', label: 'Leader Callout', icon: MessageSquareText },
  { id: 'cloud', label: 'Revision Cloud', icon: Cloud },
  { id: 'underline', label: 'Underline', icon: Underline },
  { id: 'strikethrough', label: 'Strikethrough', icon: Strikethrough },
  { id: 'redaction', label: 'Redaction Block', icon: ShieldAlert },
];

const MORE_TOOLS: { section: string; items: ToolItem[] }[] = [
  {
    section: 'Drawing & Selection',
    items: [
      { id: 'lasso', label: 'Lasso Select', icon: Lasso },
      { id: 'signature', label: 'Signature', icon: Signature },
    ],
  },
  {
    section: 'Measure & Takeoff',
    items: [
      { id: 'measure_calibrate', label: 'Calibrate Scale', icon: Compass },
      { id: 'measure_length', label: 'Length', icon: Ruler },
      { id: 'measure_polylength', label: 'Polylength', icon: Waypoints },
      { id: 'measure_area', label: 'Area', icon: Scan },
    ],
  },
  {
    section: 'Insert',
    items: [
      { id: 'hyperlink', label: 'Hyperlink', icon: Link2 },
      { id: 'bookmark', label: 'Bookmark', icon: Bookmark },
      { id: 'audio', label: 'Voice Note', icon: Mic },
    ],
  },
];

type PopoverId = null | 'color' | 'options' | 'shapes' | 'notes' | 'more';

export const ToolRail: React.FC<ToolRailProps> = ({
  activeTool,
  onSelectTool,
  dock,
  onChangeDock,
  strokeColor,
  onStrokeColorChange,
  strokeSize,
  onStrokeSizeChange,
  strokeOpacity,
  onStrokeOpacityChange,
  lineStyle,
  onLineStyleChange,
  inkToShape,
  onToggleInkToShape,
  palmRejection,
  onTogglePalmRejection,
  stylusButtonMode,
  onToggleStylusButtonMode,
  pageScale,
  onSelectScalePreset,
  backgroundPattern,
  onChangeBackground,
  curtainEnabled,
  onToggleCurtain,
}) => {
  const [openMenu, setOpenMenu] = useState<PopoverId>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openMenu]);

  const toggleMenu = (id: Exclude<PopoverId, null>) => {
    setOpenMenu((curr) => (curr === id ? null : id));
  };

  const pickTool = (tool: ToolId) => {
    onSelectTool(tool);
    setOpenMenu(null);
  };

  const isShapeActive = SHAPE_TOOLS.some((t) => t.id === activeTool);
  const isNoteActive = TEXT_NOTE_TOOLS.some((t) => t.id === activeTool);
  const isMoreActive = MORE_TOOLS.some((g) => g.items.some((t) => t.id === activeTool));
  const isMeasurementTool = activeTool.startsWith('measure_');

  const activeShapeItem = SHAPE_TOOLS.find((t) => t.id === activeTool);
  const ShapeBtnIcon = activeShapeItem?.icon || Shapes;

  const activeNoteItem = TEXT_NOTE_TOOLS.find((t) => t.id === activeTool);
  const NoteBtnIcon = activeNoteItem?.icon || Type;

  const isLeft = dock === 'left';
  const menuPosClass = isLeft ? 'left-[64px] top-1/2 -translate-y-1/2' : 'bottom-[68px] left-1/2 -translate-x-1/2';

  const coreBtnClass = (active: boolean) =>
    `flex items-center justify-center w-10 h-10 rounded-xl transition-all shrink-0 ${
      active
        ? 'bg-blue-600 text-white shadow-sm'
        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95'
    }`;

  return (
    <>
      {/* Transparent backdrop to dismiss any open popover cleanly */}
      {openMenu && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30"
          onClick={() => setOpenMenu(null)}
        />
      )}

      {/* Calm, Minimal Top Property Strip */}
      <div
        role="toolbar"
        aria-label="Tool properties"
        className="relative z-30 flex items-center justify-between gap-2 border-b border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-3 py-1.5 text-xs shrink-0"
      >
        {/* Left Group: Colors + Stroke Size */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-1.5 shrink-0" aria-label="Color palette">
            {PRIMARY_SWATCHES.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Color ${c}`}
                onClick={() => onStrokeColorChange(c)}
                style={{ backgroundColor: c }}
                className={`w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full border transition-transform ${
                  strokeColor.toLowerCase() === c.toLowerCase()
                    ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 scale-110 border-white/80'
                    : 'border-slate-300/80 dark:border-slate-600 hover:scale-105'
                }`}
              />
            ))}
            <div className="relative">
              <button
                type="button"
                aria-label="More colors and stroke style"
                aria-expanded={openMenu === 'color'}
                onClick={() => toggleMenu('color')}
                className={`flex items-center justify-center w-6 h-6 rounded-full border transition-colors ${
                  openMenu === 'color' || EXTRA_SWATCHES.some((c) => c.toLowerCase() === strokeColor.toLowerCase())
                    ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400'
                    : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
                title="More colors, opacity & line style"
              >
                <Palette className="w-3.5 h-3.5" />
              </button>

              {openMenu === 'color' && (
                <div className="fixed sm:absolute left-3 sm:left-0 top-[96px] sm:top-full sm:mt-2 z-40 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl space-y-3">
                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                      More Colors
                    </div>
                    <div className="flex items-center gap-2">
                      {EXTRA_SWATCHES.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Color ${c}`}
                          onClick={() => onStrokeColorChange(c)}
                          style={{ backgroundColor: c }}
                          className={`w-6 h-6 rounded-full border ${
                            strokeColor.toLowerCase() === c.toLowerCase()
                              ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 border-slate-400'
                              : 'border-slate-300 dark:border-slate-600'
                          }`}
                        />
                      ))}
                    </div>
                  </div>

                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px] text-slate-600 dark:text-slate-300">
                      <span>Opacity</span>
                      <span className="font-mono tabular-nums">{Math.round(strokeOpacity * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      aria-label="Stroke opacity"
                      min={15}
                      max={100}
                      value={Math.round(strokeOpacity * 100)}
                      onChange={(e) => onStrokeOpacityChange(Number(e.target.value) / 100)}
                      className="w-full accent-blue-600"
                    />
                  </label>

                  <div>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                      Line Style
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(['solid', 'dashed', 'dotted', 'dash-dot'] as LineStyle[]).map((ls) => (
                        <button
                          key={ls}
                          type="button"
                          onClick={() => onLineStyleChange(ls)}
                          className={`px-2 py-1 rounded-lg text-[11px] font-medium capitalize border transition-colors ${
                            lineStyle === ls
                              ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          {ls}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 shrink-0" />

          {/* Compact Stroke Size */}
          <label className="flex items-center gap-2 shrink-0 text-slate-600 dark:text-slate-300">
            <span
              className="inline-block rounded-full bg-slate-700 dark:bg-slate-200 shrink-0"
              style={{
                width: Math.max(4, Math.min(14, strokeSize)),
                height: Math.max(4, Math.min(14, strokeSize)),
              }}
            />
            <input
              type="range"
              aria-label="Stroke size"
              min={1}
              max={18}
              value={strokeSize}
              onChange={(e) => onStrokeSizeChange(Number(e.target.value))}
              className="w-16 sm:w-20 accent-blue-600"
            />
            <span className="w-6 font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              {strokeSize}
            </span>
          </label>
        </div>

        {/* Right Group: Compact Icon-Only Quick Toggles + Paper + Options */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleInkToShape}
            aria-label="Ink-to-Shape Hold"
            aria-pressed={inkToShape}
            title="Ink-to-Shape Hold (draw & hold to snap shapes)"
            className={`flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
              inkToShape
                ? 'border-blue-500 bg-blue-600 text-white shadow-xs'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onTogglePalmRejection}
            aria-label="Palm Rejection"
            aria-pressed={palmRejection}
            title="Palm Rejection (ignore touch so only stylus draws)"
            className={`flex items-center justify-center w-7 h-7 rounded-lg border transition-colors ${
              palmRejection
                ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 shadow-xs'
                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <HandMetal className="w-3.5 h-3.5" />
          </button>

          <select
            id="bg-pattern-select"
            aria-label="Paper pattern"
            value={backgroundPattern}
            onChange={(e) => onChangeBackground(e.target.value as BackgroundPattern)}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200"
          >
            <option value="blank">Blank</option>
            <option value="ruled">Ruled</option>
            <option value="dot">Dot Grid</option>
            <option value="graph">Graph</option>
            <option value="chalkboard">Chalkboard</option>
          </select>

          <div className="relative">
            <button
              type="button"
              aria-label="Board and stylus options"
              aria-expanded={openMenu === 'options'}
              onClick={() => toggleMenu('options')}
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                openMenu === 'options'
                  ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Options</span>
            </button>

            {openMenu === 'options' && (
              <div className="fixed sm:absolute right-3 sm:right-0 top-[96px] sm:top-full sm:mt-2 z-40 w-64 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 shadow-xl space-y-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Stylus &amp; Board
                </div>

                <button
                  type="button"
                  onClick={onToggleInkToShape}
                  aria-pressed={inkToShape}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    inkToShape
                      ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5" />
                    Ink-to-Shape Hold
                  </span>
                  <span className="text-[10px] font-semibold">{inkToShape ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={onTogglePalmRejection}
                  aria-pressed={palmRejection}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    palmRejection
                      ? 'border-slate-900 dark:border-slate-100 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <HandMetal className="w-3.5 h-3.5" />
                    Palm Rejection
                  </span>
                  <span className="text-[10px] font-semibold">{palmRejection ? 'ON' : 'OFF'}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleStylusButtonMode}
                  aria-label={`Stylus side button mode: ${stylusButtonMode}`}
                  className="flex w-full items-center justify-between rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="flex items-center gap-2">
                    <Pen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    Stylus Side Button
                  </span>
                  <span className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold capitalize">
                    {stylusButtonMode}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={onToggleCurtain}
                  aria-pressed={curtainEnabled}
                  className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-medium ${
                    curtainEnabled
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {curtainEnabled ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                    Reveal Curtain
                  </span>
                  <span className="text-[10px] font-semibold">{curtainEnabled ? 'ON' : 'OFF'}</span>
                </button>

                {isMeasurementTool && (
                  <label className="flex items-center justify-between gap-2 pt-1 text-xs text-slate-600 dark:text-slate-300">
                    <span>Scale</span>
                    <select
                      aria-label="Scale preset"
                      value={pageScale.preset}
                      onChange={(e) => {
                        const found = SCALE_PRESETS.find((p) => p.preset === e.target.value);
                        if (found) {
                          onSelectScalePreset({
                            pixelsPerUnit: found.pixelsPerUnit,
                            unit: found.unit,
                            preset: found.preset,
                          });
                        }
                      }}
                      className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-1 text-[11px] font-mono text-slate-800 dark:text-slate-100"
                    >
                      {SCALE_PRESETS.map((p) => (
                        <option key={p.preset} value={p.preset}>
                          {p.label}
                        </option>
                      ))}
                      {pageScale.preset === 'Custom' && (
                        <option value="Custom">
                          Custom ({pageScale.pixelsPerUnit.toFixed(1)} px/{pageScale.unit})
                        </option>
                      )}
                    </select>
                  </label>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 mb-1.5">
                    Toolbar Position
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => onChangeDock('left')}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium border ${
                        dock === 'left'
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <PanelLeft className="w-3 h-3" />
                      Left
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeDock('bottom')}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium border ${
                        dock === 'bottom'
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <PanelBottom className="w-3 h-3" />
                      Bottom
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeDock(dock === 'hidden' ? 'left' : 'hidden')}
                      className={`flex items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium border ${
                        dock === 'hidden'
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <EyeOff className="w-3 h-3" />
                      Hide
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Slim, Uncluttered Primary Tool Rail (9 core buttons — zero scrolling on tablets!) */}
      {dock !== 'hidden' ? (
        <aside
          aria-label="Drawing and annotation tools"
          className={
            isLeft
              ? 'fixed left-2.5 top-1/2 -translate-y-1/2 z-30 flex flex-col gap-1 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-lg backdrop-blur-sm w-[52px]'
              : 'fixed bottom-3 left-1/2 -translate-x-1/2 z-30 flex flex-row items-center gap-1 rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-lg backdrop-blur-sm'
          }
        >
          {/* Navigate */}
          <button
            type="button"
            aria-label="Select (V)"
            title="Select (V)"
            aria-pressed={activeTool === 'select'}
            onClick={() => pickTool('select')}
            className={coreBtnClass(activeTool === 'select')}
          >
            <MousePointer2 className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Pan Canvas (Space)"
            title="Pan Canvas (Space)"
            aria-pressed={activeTool === 'hand'}
            onClick={() => pickTool('hand')}
            className={coreBtnClass(activeTool === 'hand')}
          >
            <Hand className="w-[18px] h-[18px]" />
          </button>

          <div className={isLeft ? 'h-px w-full bg-slate-200 dark:bg-slate-800 my-0.5' : 'w-px h-6 bg-slate-200 dark:bg-slate-800 mx-0.5'} />

          {/* Essential Ink */}
          <button
            type="button"
            aria-label="Stylus Pen (P)"
            title="Stylus Pen (P)"
            aria-pressed={activeTool === 'pen'}
            onClick={() => pickTool('pen')}
            className={`${coreBtnClass(activeTool === 'pen')} relative`}
          >
            <Pen className="w-[18px] h-[18px]" />
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full border border-white dark:border-slate-900"
              style={{ backgroundColor: strokeColor === '#ffffff' ? '#94a3b8' : strokeColor }}
            />
          </button>
          <button
            type="button"
            aria-label="Calligraphy Pen"
            title="Calligraphy Pen"
            aria-pressed={activeTool === 'calligraphy'}
            onClick={() => pickTool('calligraphy')}
            className={`${coreBtnClass(activeTool === 'calligraphy')} relative`}
          >
            <Feather className="w-[18px] h-[18px]" />
            <span
              aria-hidden="true"
              className="absolute bottom-1.5 right-1.5 w-2 h-2 rounded-full border border-white dark:border-slate-900"
              style={{ backgroundColor: strokeColor === '#ffffff' ? '#94a3b8' : strokeColor }}
            />
          </button>
          <button
            type="button"
            aria-label="Highlighter (H)"
            title="Highlighter (H)"
            aria-pressed={activeTool === 'highlighter'}
            onClick={() => pickTool('highlighter')}
            className={coreBtnClass(activeTool === 'highlighter')}
          >
            <Highlighter className="w-[18px] h-[18px]" />
          </button>
          <button
            type="button"
            aria-label="Object Eraser (E)"
            title="Object Eraser (E)"
            aria-pressed={activeTool === 'eraser'}
            onClick={() => pickTool('eraser')}
            className={coreBtnClass(activeTool === 'eraser')}
          >
            <Eraser className="w-[18px] h-[18px]" />
          </button>

          <div className={isLeft ? 'h-px w-full bg-slate-200 dark:bg-slate-800 my-0.5' : 'w-px h-6 bg-slate-200 dark:bg-slate-800 mx-0.5'} />

          {/* Grouped Shapes Popover */}
          <div className="relative">
            <button
              type="button"
              aria-label="Shapes menu"
              title={activeShapeItem?.label || 'Shapes'}
              aria-expanded={openMenu === 'shapes'}
              onClick={() => toggleMenu('shapes')}
              className={coreBtnClass(isShapeActive || openMenu === 'shapes')}
            >
              <ShapeBtnIcon className="w-[18px] h-[18px]" />
            </button>
            {openMenu === 'shapes' && (
              <div className={`fixed ${menuPosClass} z-40 w-48 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 shadow-xl`}>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 px-2 pb-1">
                  Shapes
                </div>
                <div className="space-y-0.5">
                  {SHAPE_TOOLS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => pickTool(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
                          activeTool === item.id
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Grouped Text & Notes Popover */}
          <div className="relative">
            <button
              type="button"
              aria-label="Text and notes menu"
              title={activeNoteItem?.label || 'Text & Notes'}
              aria-expanded={openMenu === 'notes'}
              onClick={() => toggleMenu('notes')}
              className={coreBtnClass(isNoteActive || openMenu === 'notes')}
            >
              <NoteBtnIcon className="w-[18px] h-[18px]" />
            </button>
            {openMenu === 'notes' && (
              <div className={`fixed ${menuPosClass} z-40 w-52 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 shadow-xl`}>
                <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 px-2 pb-1">
                  Text &amp; Review
                </div>
                <div className="space-y-0.5">
                  {TEXT_NOTE_TOOLS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => pickTool(item.id)}
                        className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
                          activeTool === item.id
                            ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                            : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Laser Pointer */}
          <button
            type="button"
            aria-label="Laser Pointer"
            title="Laser Pointer"
            aria-pressed={activeTool === 'laser'}
            onClick={() => pickTool('laser')}
            className={coreBtnClass(activeTool === 'laser')}
          >
            <Crosshair className="w-[18px] h-[18px]" />
          </button>

          {/* More Tools Popover (Lasso, Calligraphy, Signature, Takeoff, Insert) */}
          <div className="relative">
            <button
              type="button"
              aria-label="More tools"
              title="More tools (Lasso, Calligraphy, Measure, Insert)"
              aria-expanded={openMenu === 'more'}
              onClick={() => toggleMenu('more')}
              className={coreBtnClass(isMoreActive || openMenu === 'more')}
            >
              <MoreHorizontal className="w-[18px] h-[18px]" />
            </button>
            {openMenu === 'more' && (
              <div className={`fixed ${menuPosClass} z-40 w-60 max-h-[75vh] overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5 shadow-xl space-y-2.5`}>
                {MORE_TOOLS.map((group) => (
                  <div key={group.section}>
                    <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-400 px-2 pb-1">
                      {group.section}
                    </div>
                    <div className="grid grid-cols-1 gap-0.5">
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => pickTool(item.id)}
                            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium ${
                              activeTool === item.id
                                ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                          >
                            <Icon className="w-4 h-4" />
                            <span>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </aside>
      ) : (
        <button
          type="button"
          onClick={() => onChangeDock('left')}
          aria-label="Show toolbar"
          className="fixed left-2.5 top-1/2 -translate-y-1/2 z-30 flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 shadow-md text-slate-600 dark:text-slate-300"
        >
          <PanelLeft className="w-4 h-4" />
        </button>
      )}
    </>
  );
};
