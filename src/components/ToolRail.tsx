import React from 'react';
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

const SWATCHES = [
  '#0f172a',
  '#2563eb',
  '#0284c7',
  '#059669',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#fde047',
  '#ffffff',
];

const TOOL_GROUPS: {
  group: string;
  items: { id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }[];
}[] = [
  {
    group: 'Navigate',
    items: [
      { id: 'select', label: 'Select (V)', icon: MousePointer2 },
      { id: 'lasso', label: 'Lasso Select', icon: Lasso },
      { id: 'hand', label: 'Pan Canvas (Space)', icon: Hand },
    ],
  },
  {
    group: 'Ink',
    items: [
      { id: 'pen', label: 'Stylus Pen (P)', icon: Pen },
      { id: 'calligraphy', label: 'Calligraphy Pen', icon: Feather },
      { id: 'highlighter', label: 'Behind-Text Highlighter (H)', icon: Highlighter },
      { id: 'eraser', label: 'Object Eraser (E)', icon: Eraser },
    ],
  },
  {
    group: 'Shapes',
    items: [
      { id: 'line', label: 'Line (L)', icon: Minus },
      { id: 'arrow', label: 'Arrow', icon: MoveUpRight },
      { id: 'rect', label: 'Rectangle (R)', icon: Square },
      { id: 'ellipse', label: 'Circle / Ellipse (O)', icon: Circle },
      { id: 'polygon', label: 'Polygon', icon: Pentagon },
    ],
  },
  {
    group: 'Review',
    items: [
      { id: 'text', label: 'Text Box (T)', icon: Type },
      { id: 'callout', label: 'Leader Callout', icon: MessageSquareText },
      { id: 'cloud', label: 'Revision Cloud', icon: Cloud },
      { id: 'underline', label: 'Underline', icon: Underline },
      { id: 'strikethrough', label: 'Strikethrough', icon: Strikethrough },
      { id: 'redaction', label: 'Redaction Block', icon: ShieldAlert },
      { id: 'sticky', label: 'Sticky Note', icon: StickyNote },
    ],
  },
  {
    group: 'Takeoff',
    items: [
      { id: 'measure_calibrate', label: '2-Point Scale Calibrate', icon: Compass },
      { id: 'measure_length', label: 'Length Measurement', icon: Ruler },
      { id: 'measure_polylength', label: 'Polylength Takeoff', icon: Waypoints },
      { id: 'measure_area', label: 'Area / Polygon Takeoff', icon: Scan },
    ],
  },
  {
    group: 'Present & Insert',
    items: [
      { id: 'laser', label: 'Laser Pointer', icon: Crosshair },
      { id: 'signature', label: 'Handwritten Signature', icon: Signature },
      { id: 'hyperlink', label: 'Insert Hyperlink', icon: Link2 },
      { id: 'bookmark', label: 'Insert Page Bookmark', icon: Bookmark },
      { id: 'audio', label: 'Inline Voice Note', icon: Mic },
    ],
  },
];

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
  const isMeasurementTool = activeTool.startsWith('measure_');
  const isShapeOrLineTool = ['line', 'arrow', 'rect', 'ellipse', 'polygon', 'measure_length', 'measure_polylength', 'measure_area'].includes(
    activeTool
  );

  return (
    <>
      {/* Contextual Top Property Strip (touch-friendly on tablets) */}
      <div
        role="toolbar"
        aria-label="Tool properties"
        className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2 text-xs shrink-0 touch-pan-x"
      >
        {/* Color Swatches */}
        <div className="flex items-center gap-1.5 shrink-0" aria-label="Color palette">
          {SWATCHES.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => onStrokeColorChange(c)}
              style={{ backgroundColor: c }}
              className={`w-6 h-6 sm:w-6 sm:h-6 rounded-full border transition-transform ${
                strokeColor.toLowerCase() === c.toLowerCase()
                  ? 'ring-2 ring-blue-500 ring-offset-1 dark:ring-offset-slate-900 scale-110 border-slate-400'
                  : 'border-slate-300 dark:border-slate-600 hover:scale-105'
              }`}
            />
          ))}
        </div>

        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 shrink-0" />

        {/* Stroke Width */}
        <label className="flex items-center gap-1.5 shrink-0 text-slate-600 dark:text-slate-300">
          <span>Size</span>
          <input
            type="range"
            aria-label="Stroke size"
            min={1}
            max={18}
            value={strokeSize}
            onChange={(e) => onStrokeSizeChange(Number(e.target.value))}
            className="w-16 accent-blue-600"
          />
          <span className="w-7 font-mono tabular-nums text-[11px]">{strokeSize}px</span>
        </label>

        {/* Opacity */}
        <label className="flex items-center gap-1.5 shrink-0 text-slate-600 dark:text-slate-300">
          <span>Opacity</span>
          <input
            type="range"
            aria-label="Stroke opacity"
            min={15}
            max={100}
            value={Math.round(strokeOpacity * 100)}
            onChange={(e) => onStrokeOpacityChange(Number(e.target.value) / 100)}
            className="w-14 accent-blue-600"
          />
          <span className="w-8 font-mono tabular-nums text-[11px]">{Math.round(strokeOpacity * 100)}%</span>
        </label>

        {/* Engineering Line Styles */}
        {isShapeOrLineTool && (
          <>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 shrink-0" />
            <div className="flex items-center gap-0.5 rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 shrink-0">
              {(['solid', 'dashed', 'dotted', 'dash-dot'] as LineStyle[]).map((ls) => (
                <button
                  key={ls}
                  type="button"
                  onClick={() => onLineStyleChange(ls)}
                  className={`px-2 py-0.5 rounded text-[11px] font-medium capitalize transition-colors whitespace-nowrap ${
                    lineStyle === ls
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {ls}
                </button>
              ))}
            </div>
          </>
        )}

        {/* Scale Preset Selector when using measurement tools */}
        {isMeasurementTool && (
          <>
            <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 shrink-0" />
            <label className="flex items-center gap-1.5 shrink-0 text-slate-600 dark:text-slate-300">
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
                className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-xs font-mono text-slate-800 dark:text-slate-100"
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
          </>
        )}

        <div className="w-px h-4 bg-slate-200 dark:bg-slate-700 shrink-0" />

        {/* Ink-to-Shape Pro Toggle */}
        <button
          type="button"
          onClick={onToggleInkToShape}
          aria-pressed={inkToShape}
          className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            inkToShape
              ? 'bg-blue-600 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
          title="Draw and hold to snap strokes into clean shapes, then move while holding to resize"
        >
          <Sparkles className="w-3 h-3" />
          <span>Ink-to-Shape</span>
        </button>

        {/* Palm Rejection Toggle */}
        <button
          type="button"
          onClick={onTogglePalmRejection}
          aria-pressed={palmRejection}
          className={`flex items-center gap-1 rounded-md px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            palmRejection
              ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
          title="Ignore touch input so only stylus or mouse draws"
        >
          <HandMetal className="w-3.5 h-3.5" />
          <span>Palm Reject</span>
        </button>

        {/* Stylus Side/Barrel Button Mode (Pen ↔ Eraser) */}
        <button
          type="button"
          onClick={onToggleStylusButtonMode}
          aria-label={`Stylus side button mode: ${stylusButtonMode}`}
          className="flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          title="Stylus barrel button switches Pen ↔ Eraser (click to choose Toggle or Hold mode)"
        >
          <Pen className="w-3 h-3 text-blue-600 dark:text-blue-400" />
          <span>Btn: {stylusButtonMode === 'toggle' ? 'Toggle' : 'Hold'}</span>
        </button>

        {/* Presentation Curtain / Spotlight */}
        <button
          type="button"
          onClick={onToggleCurtain}
          aria-pressed={curtainEnabled}
          className={`flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
            curtainEnabled
              ? 'bg-amber-600 text-white'
              : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
          title="Toggle Curtain / Spotlight answer reveal shade"
        >
          {curtainEnabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
          <span>Curtain</span>
        </button>

        {/* Background Grid Pattern Quick Switch */}
        <div className="ml-auto flex items-center gap-1 shrink-0">
          <label htmlFor="bg-pattern-select" className="text-slate-500 dark:text-slate-400">
            Paper
          </label>
          <select
            id="bg-pattern-select"
            value={backgroundPattern}
            onChange={(e) => onChangeBackground(e.target.value as BackgroundPattern)}
            className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-0.5 text-xs text-slate-800 dark:text-slate-100"
          >
            <option value="blank">Blank</option>
            <option value="ruled">Ruled</option>
            <option value="dot">Dot Grid</option>
            <option value="graph">Graph Paper</option>
            <option value="chalkboard">Chalkboard</option>
          </select>

          {/* Dock Position Switcher */}
          <div className="flex items-center rounded border border-slate-200 dark:border-slate-700 p-0.5 ml-1">
            <button
              type="button"
              aria-label="Dock toolbar left"
              onClick={() => onChangeDock('left')}
              className={`p-1 rounded ${dock === 'left' ? 'bg-slate-200 dark:bg-slate-700' : ''}`}
              title="Dock tools on left"
            >
              <PanelLeft className="w-3 h-3" />
            </button>
            <button
              type="button"
              aria-label="Dock toolbar bottom"
              onClick={() => onChangeDock('bottom')}
              className={`p-1 rounded ${dock === 'bottom' ? 'bg-slate-200 dark:bg-slate-700' : ''}`}
              title="Dock tools on bottom"
            >
              <PanelBottom className="w-3 h-3" />
            </button>
            <button
              type="button"
              aria-label="Hide toolbar"
              onClick={() => onChangeDock(dock === 'hidden' ? 'left' : 'hidden')}
              className={`p-1 rounded ${dock === 'hidden' ? 'bg-blue-600 text-white' : ''}`}
              title="Auto-hide tool rail"
            >
              <EyeOff className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Primary Dockable Tool Rail (touch-sized targets for easy tablet picking) */}
      {dock !== 'hidden' && (
        <aside
          aria-label="Drawing and annotation tools"
          className={
            dock === 'left'
              ? 'fixed left-2 top-[104px] bottom-3 z-20 flex flex-col gap-1 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-md backdrop-blur-sm w-[54px] touch-pan-y'
              : 'fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-row items-center gap-1 overflow-x-auto max-w-[94vw] rounded-xl border border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 p-1.5 shadow-md backdrop-blur-sm touch-pan-x'
          }
        >
          {TOOL_GROUPS.map((group, gIdx) => (
            <React.Fragment key={group.group}>
              {gIdx > 0 && (
                <div
                  className={
                    dock === 'left'
                      ? 'h-px w-full bg-slate-200 dark:bg-slate-800 my-0.5 shrink-0'
                      : 'w-px h-7 bg-slate-200 dark:bg-slate-800 mx-0.5 shrink-0'
                  }
                />
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTool === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-label={item.label}
                    aria-pressed={active}
                    title={item.label}
                    onClick={() => onSelectTool(item.id)}
                    className={`flex items-center justify-center w-10 h-10 rounded-lg transition-colors shrink-0 ${
                      active
                        ? 'bg-blue-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:bg-slate-200 dark:active:bg-slate-700'
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </button>
                );
              })}
            </React.Fragment>
          ))}
        </aside>
      )}
    </>
  );
};
