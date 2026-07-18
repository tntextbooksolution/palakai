import {
  Trash2,
  Lock,
  Unlock,
  ChevronsUp,
  ChevronsDown,
  Type,
} from 'lucide-react';
import { ElementStyle, StrokeStyle, FillStyle, ToolType, WhiteboardElement } from '../types';

interface PropertiesPanelProps {
  activeTool: ToolType;
  selectedElement: WhiteboardElement | null;
  style: ElementStyle;
  onChangeStyle: (newStyle: Partial<ElementStyle>) => void;
  onDeleteSelected: () => void;
  onOrderElement: (direction: 'front' | 'back') => void;
  onToggleLock: () => void;
}

const PRESET_COLORS = [
  '#000000', // Black
  '#ef4444', // Red
  '#f97316', // Orange
  '#eab308', // Yellow
  '#22c55e', // Green
  '#3b82f6', // Blue
  '#6366f1', // Indigo
  '#a855f7', // Purple
  '#ec4899', // Pink
  '#ffffff', // White
];

const STICKY_COLORS = [
  { value: '#fef08a', label: 'Yellow' },
  { value: '#bfdbfe', label: 'Blue' },
  { value: '#bbf7d0', label: 'Green' },
  { value: '#fbcfe8', label: 'Pink' },
  { value: '#e9d5ff', label: 'Purple' },
  { value: '#fed7aa', label: 'Orange' },
];

export default function PropertiesPanel({
  activeTool,
  selectedElement,
  style,
  onChangeStyle,
  onDeleteSelected,
  onOrderElement,
  onToggleLock,
}: PropertiesPanelProps) {
  // Determine if a property is applicable
  const hasSelected = !!selectedElement;
  const currentType = selectedElement ? selectedElement.type : activeTool;

  const showStrokeColor = currentType !== 'eraser' && currentType !== 'laser';
  const showFillColor = [
    'rectangle',
    'circle',
    'triangle',
    'diamond',
  ].includes(currentType);
  const showStrokeWidth = [
    'pen',
    'pencil',
    'highlighter',
    'line',
    'arrow',
    'rectangle',
    'circle',
    'triangle',
    'diamond',
  ].includes(currentType);
  const showStrokeStyle = showStrokeWidth;
  const showFillStyle = showFillColor;
  const showOpacity = currentType !== 'eraser' && currentType !== 'laser';
  const showTextFont = currentType === 'text' || currentType === 'sticky' || (hasSelected && selectedElement.type === 'text');
  const showStickyColor = currentType === 'sticky' || (hasSelected && selectedElement.type === 'sticky');

  const currentStyle = selectedElement ? selectedElement.style : style;

  return (
    <div className="fixed right-4 lg:right-0 top-24 lg:top-0 z-40 w-72 h-auto lg:h-full max-h-[80vh] lg:max-h-none overflow-y-auto bg-white/85 dark:bg-neutral-900/85 lg:bg-white lg:dark:bg-neutral-900 border border-neutral-200/50 dark:border-neutral-800/50 lg:border-t-0 lg:border-b-0 lg:border-r-0 lg:border-l rounded-2xl lg:rounded-none shadow-xl lg:shadow-sm backdrop-blur-md lg:backdrop-blur-none p-5 flex flex-col gap-5 font-sans text-neutral-800 dark:text-neutral-200 transition-all select-none">
      <div className="flex items-center justify-between pb-2 border-b border-neutral-100 dark:border-neutral-800">
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-400">
          {hasSelected ? `Selection (${selectedElement.type})` : 'Default Styles'}
        </span>
        {hasSelected && selectedElement.isLocked && (
          <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded">
            <Lock size={10} /> Locked
          </span>
        )}
      </div>

      {/* STICKY COLORS */}
      {showStickyColor && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Sticky Note Color</label>
          <div className="grid grid-cols-6 gap-1.5">
            {STICKY_COLORS.map((c) => {
              const isActive = currentStyle.stickyColor === c.value;
              return (
                <button
                  key={c.value}
                  onClick={() => onChangeStyle({ stickyColor: c.value, fillColor: c.value })}
                  style={{ backgroundColor: c.value }}
                  className={`w-8 h-8 rounded-lg border cursor-pointer transition ${
                    isActive
                      ? 'border-neutral-900 scale-105 shadow-md ring-2 ring-neutral-400 dark:ring-neutral-600'
                      : 'border-neutral-200 dark:border-neutral-800 hover:scale-105'
                  }`}
                  title={c.label}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* STROKE COLOR */}
      {showStrokeColor && !showStickyColor && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Stroke Color</label>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESET_COLORS.map((color) => {
              const isActive = currentStyle.strokeColor.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  onClick={() => onChangeStyle({ strokeColor: color })}
                  style={{ backgroundColor: color }}
                  className={`w-8 h-8 rounded-lg border cursor-pointer transition ${
                    isActive
                      ? 'border-neutral-950 scale-105 shadow-md ring-2 ring-neutral-400 dark:ring-neutral-600'
                      : 'border-neutral-200 dark:border-neutral-800 hover:scale-105'
                  }`}
                  title={color}
                />
              );
            })}
            {/* Custom hex input */}
            <input
              type="color"
              value={currentStyle.strokeColor}
              onChange={(e) => onChangeStyle({ strokeColor: e.target.value })}
              className="w-8 h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer overflow-hidden p-0 bg-transparent"
              title="Custom Color"
            />
          </div>
        </div>
      )}

      {/* FILL STYLE */}
      {showFillStyle && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Fill Style</label>
          <div className="flex bg-neutral-100 dark:bg-neutral-950 p-1 rounded-xl">
            {(['none', 'semi', 'solid'] as FillStyle[]).map((f) => (
              <button
                key={f}
                onClick={() => onChangeStyle({ fillStyle: f })}
                className={`flex-1 text-xs font-medium py-1.5 rounded-lg transition ${
                  currentStyle.fillStyle === f
                    ? 'bg-white dark:bg-neutral-800 shadow text-neutral-900 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {f === 'none' ? 'Transparent' : f === 'semi' ? 'Translucent' : 'Opaque'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* FILL COLOR */}
      {showFillColor && currentStyle.fillStyle !== 'none' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Fill Color</label>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESET_COLORS.map((color) => {
              const isActive = currentStyle.fillColor.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  onClick={() => onChangeStyle({ fillColor: color })}
                  style={{ backgroundColor: color }}
                  className={`w-8 h-8 rounded-lg border cursor-pointer transition ${
                    isActive
                      ? 'border-neutral-950 scale-105 shadow-md ring-2 ring-neutral-400'
                      : 'border-neutral-200 dark:border-neutral-800 hover:scale-105'
                  }`}
                  title={color}
                />
              );
            })}
            <input
              type="color"
              value={currentStyle.fillColor}
              onChange={(e) => onChangeStyle({ fillColor: e.target.value })}
              className="w-8 h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer overflow-hidden p-0 bg-transparent"
              title="Custom Color"
            />
          </div>
        </div>
      )}

      {/* STROKE WIDTH */}
      {showStrokeWidth && (
        <div className="flex flex-col gap-1.5">
          <div className="flex justify-between items-center">
            <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Stroke Thickness</label>
            <span className="text-xs font-mono font-bold text-neutral-600 dark:text-neutral-400">{currentStyle.strokeWidth}px</span>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="range"
              min="1"
              max="20"
              value={currentStyle.strokeWidth}
              onChange={(e) => onChangeStyle({ strokeWidth: parseInt(e.target.value) })}
              className="flex-1 accent-neutral-900 dark:accent-neutral-100 h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg cursor-pointer"
            />
          </div>
          <div className="flex gap-1.5 mt-1">
            {[2, 4, 8, 12].map((w) => (
              <button
                key={w}
                onClick={() => onChangeStyle({ strokeWidth: w })}
                className={`flex-1 text-[10px] py-1 border rounded-lg transition ${
                  currentStyle.strokeWidth === w
                    ? 'border-neutral-900 bg-neutral-50 dark:border-neutral-100 dark:bg-neutral-800 font-bold'
                    : 'border-neutral-200 dark:border-neutral-800 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-500'
                }`}
              >
                {w === 2 ? 'Thin' : w === 4 ? 'Medium' : w === 8 ? 'Thick' : 'Extra'}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* STROKE STYLE */}
      {showStrokeStyle && (
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Stroke Line Pattern</label>
          <div className="flex bg-neutral-100 dark:bg-neutral-950 p-1 rounded-xl">
            {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((s) => (
              <button
                key={s}
                onClick={() => onChangeStyle({ strokeStyle: s })}
                className={`flex-1 text-xs font-medium py-1 rounded-lg capitalize transition ${
                  currentStyle.strokeStyle === s
                    ? 'bg-white dark:bg-neutral-800 shadow text-neutral-900 dark:text-white'
                    : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* TEXT FONTS */}
      {showTextFont && (
        <div className="flex flex-col gap-3 border-t border-neutral-100 dark:border-neutral-800 pt-3">
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center">
              <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Font Size</label>
              <span className="text-xs font-mono font-bold text-neutral-600 dark:text-neutral-400">{currentStyle.fontSize}px</span>
            </div>
            <input
              type="range"
              min="12"
              max="72"
              step="4"
              value={currentStyle.fontSize}
              onChange={(e) => onChangeStyle({ fontSize: parseInt(e.target.value) })}
              className="w-full accent-neutral-900 dark:accent-neutral-100 h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Font Family</label>
            <div className="flex bg-neutral-100 dark:bg-neutral-950 p-1 rounded-xl">
              {(['sans', 'serif', 'mono'] as const).map((font) => (
                <button
                  key={font}
                  onClick={() => onChangeStyle({ fontFamily: font })}
                  style={{
                    fontFamily:
                      font === 'sans'
                        ? 'Inter, sans-serif'
                        : font === 'serif'
                        ? 'Georgia, serif'
                        : 'JetBrains Mono, monospace',
                  }}
                  className={`flex-1 text-xs py-1.5 rounded-lg transition ${
                    currentStyle.fontFamily === font
                      ? 'bg-white dark:bg-neutral-800 shadow text-neutral-900 dark:text-white font-bold'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  Abc
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* OPACITY */}
      {showOpacity && (
        <div className="flex flex-col gap-1.5 border-t border-neutral-100 dark:border-neutral-800 pt-3">
          <div className="flex justify-between items-center">
            <label className="text-xs font-semibold text-neutral-500 dark:text-neutral-400">Opacity</label>
            <span className="text-xs font-mono font-bold text-neutral-600 dark:text-neutral-400">{Math.round(currentStyle.opacity * 100)}%</span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={currentStyle.opacity}
            onChange={(e) => onChangeStyle({ opacity: parseFloat(e.target.value) })}
            className="w-full accent-neutral-900 dark:accent-neutral-100 h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg cursor-pointer"
          />
        </div>
      )}

      {/* SELECTION EXTRA CONTROLS */}
      {hasSelected && (
        <div className="flex flex-col gap-2 border-t border-neutral-100 dark:border-neutral-800 pt-3 mt-1">
          <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400 mb-1">Actions</span>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => onOrderElement('front')}
              className="flex items-center justify-center gap-1 text-xs py-2 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-800/40 dark:hover:bg-neutral-800/80 border border-neutral-200/50 dark:border-neutral-800 rounded-xl transition"
              title="Bring to Front"
              disabled={selectedElement.isLocked}
            >
              <ChevronsUp size={14} />
              <span>Bring Up</span>
            </button>
            <button
              onClick={() => onOrderElement('back')}
              className="flex items-center justify-center gap-1 text-xs py-2 bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-800/40 dark:hover:bg-neutral-800/80 border border-neutral-200/50 dark:border-neutral-800 rounded-xl transition"
              title="Send to Back"
              disabled={selectedElement.isLocked}
            >
              <ChevronsDown size={14} />
              <span>Send Down</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2 mt-1">
            <button
              onClick={onToggleLock}
              className={`flex items-center justify-center gap-1.5 text-xs py-2 border rounded-xl transition cursor-pointer ${
                selectedElement.isLocked
                  ? 'bg-amber-500/10 border-amber-500/35 text-amber-600 hover:bg-amber-500/20'
                  : 'bg-neutral-50 hover:bg-neutral-100 dark:bg-neutral-800/40 dark:hover:bg-neutral-800/80 border-neutral-200/50 dark:border-neutral-800 text-neutral-600 dark:text-neutral-300'
              }`}
            >
              {selectedElement.isLocked ? (
                <>
                  <Unlock size={14} />
                  <span>Unlock</span>
                </>
              ) : (
                <>
                  <Lock size={14} />
                  <span>Lock</span>
                </>
              )}
            </button>

            <button
              onClick={onDeleteSelected}
              className="flex items-center justify-center gap-1.5 text-xs py-2 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 border border-rose-500/25 rounded-xl transition cursor-pointer"
              title="Delete element"
            >
              <Trash2 size={14} />
              <span>Delete</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
