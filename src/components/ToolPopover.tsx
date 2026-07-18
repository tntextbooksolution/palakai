import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Lock,
  Unlock,
  RotateCcw,
  Star,
  Plus,
  X,
  Type,
  Palette,
  Minus,
} from 'lucide-react';
import { ToolType, ElementStyle, StrokeStyle, FillStyle } from '../types';

interface ToolPopoverProps {
  activeTool: ToolType;
  onClose: () => void;
  style: ElementStyle;
  onChangeStyle: (newStyle: Partial<ElementStyle>) => void;
  isLocked: boolean;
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

export default function ToolPopover({
  activeTool,
  onClose,
  style,
  onChangeStyle,
  isLocked,
  onToggleLock,
}: ToolPopoverProps) {
  // Recent Colors logic
  const [recentColors, setRecentColors] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('whiteboard_recent_colors');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [isSaved, setIsSaved] = useState(false);

  // Auto-close on ESC is handled in parent, but nice to have here as backup
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const addRecentColor = (color: string) => {
    if (!color || color === 'none' || color === '#ffffff') return;
    setRecentColors((prev) => {
      const filtered = prev.filter((c) => c.toLowerCase() !== color.toLowerCase());
      const next = [color, ...filtered].slice(0, 5); // keep 5 recent colors
      localStorage.setItem('whiteboard_recent_colors', JSON.stringify(next));
      return next;
    });
  };

  const handleSetDefault = () => {
    localStorage.setItem('whiteboard_default_style', JSON.stringify(style));
    setIsSaved(true);
    setTimeout(() => setIsSaved(false), 1500);
  };

  const handleResetSettings = () => {
    onChangeStyle({
      strokeColor: '#000000',
      fillColor: '#3b82f6',
      strokeWidth: 2,
      strokeStyle: 'solid',
      fillStyle: 'none',
      opacity: 1.0,
      fontSize: 18,
      fontFamily: 'sans',
      stickyColor: '#fef08a',
    });
  };

  // Determine applicability of features
  const isSticky = activeTool === 'sticky';
  const showStrokeColor = activeTool !== 'laser' && activeTool !== 'eraser';
  const showFillColor = ['rectangle', 'circle', 'triangle', 'diamond'].includes(activeTool);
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
  ].includes(activeTool);
  const showStrokeStyle = showStrokeWidth;
  const showFillStyle = showFillColor;
  const showOpacity = activeTool !== 'laser' && activeTool !== 'eraser';
  const showTextFont = activeTool === 'text' || activeTool === 'sticky';
  const showStickyColor = activeTool === 'sticky';

  // Capitalize tool title
  const toolTitle = activeTool.charAt(0).toUpperCase() + activeTool.slice(1);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.93, y: 10 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.93, y: 10 }}
      transition={{ duration: 0.15, ease: 'easeOut' }}
      className="fixed top-32 left-1/2 -translate-x-1/2 md:left-20 md:translate-x-0 md:top-1/2 md:-translate-y-1/2 w-[92vw] md:w-76 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl p-5 flex flex-col gap-4.5 z-[60] overflow-y-auto max-h-[calc(100vh-150px)] md:max-h-[calc(100vh-100px)] scrollbar-none"
    >
      {/* Header */}
      <div className="flex items-center justify-between pb-2.5 border-b border-neutral-100 dark:border-neutral-800 shrink-0">
        <span className="text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500 flex items-center gap-1.5">
          <Palette size={13} className="text-blue-500" />
          {toolTitle} Config
        </span>
        <button
          onClick={onClose}
          className="text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 p-1 rounded-lg transition cursor-pointer"
        >
          <X size={14} />
        </button>
      </div>

      {/* STICKY NOTE COLORS */}
      {showStickyColor && (
        <div className="flex flex-col gap-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            Sticky Note Color
          </label>
          <div className="grid grid-cols-6 gap-2">
            {STICKY_COLORS.map((c) => {
              const isActive = style.stickyColor === c.value;
              return (
                <button
                  key={c.value}
                  onClick={() => {
                    onChangeStyle({ stickyColor: c.value, fillColor: c.value });
                    addRecentColor(c.value);
                  }}
                  style={{ backgroundColor: c.value }}
                  className={`w-8 h-8 rounded-lg border cursor-pointer transition-all duration-150 ${
                    isActive
                      ? 'border-neutral-950 dark:border-white scale-110 shadow-md ring-2 ring-neutral-300 dark:ring-neutral-700'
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
        <div className="flex flex-col gap-2">
          <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            Stroke Color
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESET_COLORS.map((color) => {
              const isActive = style.strokeColor.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  onClick={() => {
                    onChangeStyle({ strokeColor: color });
                    addRecentColor(color);
                  }}
                  style={{ backgroundColor: color }}
                  className={`w-7 h-7 rounded-lg border cursor-pointer transition-all duration-150 ${
                    isActive
                      ? 'border-neutral-950 dark:border-white scale-110 shadow-md ring-2 ring-neutral-300 dark:ring-neutral-700'
                      : 'border-neutral-200 dark:border-neutral-800 hover:scale-105'
                  }`}
                  title={color}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* RECENT COLORS */}
      {showStrokeColor && recentColors.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500 flex items-center gap-1">
            <span>Recent Colors</span>
          </label>
          <div className="flex gap-2">
            {recentColors.map((color, index) => {
              const targetProp = isSticky ? style.stickyColor : style.strokeColor;
              const isActive = targetProp?.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={`${color}-${index}`}
                  onClick={() => {
                    if (isSticky) {
                      onChangeStyle({ stickyColor: color, fillColor: color });
                    } else {
                      onChangeStyle({ strokeColor: color });
                    }
                  }}
                  style={{ backgroundColor: color }}
                  className={`w-6 h-6 rounded-md border cursor-pointer transition-all duration-150 ${
                    isActive
                      ? 'border-neutral-950 dark:border-white scale-110 shadow ring-2 ring-neutral-200 dark:ring-neutral-700'
                      : 'border-neutral-200 dark:border-neutral-800 hover:scale-105'
                  }`}
                  title={color}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* ADD CUSTOM COLOR */}
      {showStrokeColor && (
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-neutral-500">Custom Color</span>
          <div className="relative w-8 h-8 rounded-lg border border-neutral-200 dark:border-neutral-800 cursor-pointer overflow-hidden flex items-center justify-center hover:scale-105 hover:border-neutral-400 dark:hover:border-neutral-600 transition-all shadow-sm">
            <Plus size={14} className="absolute text-neutral-500 pointer-events-none" />
            <input
              type="color"
              value={isSticky ? style.stickyColor : style.strokeColor}
              onChange={(e) => {
                const val = e.target.value;
                if (isSticky) {
                  onChangeStyle({ stickyColor: val, fillColor: val });
                } else {
                  onChangeStyle({ strokeColor: val });
                }
                addRecentColor(val);
              }}
              className="opacity-0 w-full h-full cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* FILL STYLE & FILL COLOR */}
      {showFillStyle && (
        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-neutral-100 dark:border-neutral-800">
          <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            Fill Style
          </label>
          <div className="flex bg-neutral-100 dark:bg-neutral-950 p-1 rounded-xl">
            {(['none', 'semi', 'solid'] as FillStyle[]).map((f) => (
              <button
                key={f}
                onClick={() => onChangeStyle({ fillStyle: f })}
                className={`flex-1 text-xs font-semibold py-1.5 rounded-lg transition-all ${
                  style.fillStyle === f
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

      {showFillColor && style.fillStyle !== 'none' && (
        <div className="flex flex-col gap-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            Fill Color
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            {PRESET_COLORS.map((color) => {
              const isActive = style.fillColor.toLowerCase() === color.toLowerCase();
              return (
                <button
                  key={color}
                  onClick={() => onChangeStyle({ fillColor: color })}
                  style={{ backgroundColor: color }}
                  className={`w-7 h-7 rounded-lg border cursor-pointer transition-all duration-150 ${
                    isActive
                      ? 'border-neutral-950 dark:border-white scale-110 shadow-md ring-2 ring-neutral-300 dark:ring-neutral-700'
                      : 'border-neutral-200 dark:border-neutral-800 hover:scale-105'
                  }`}
                  title={color}
                />
              );
            })}
          </div>
        </div>
      )}

      {/* STROKE WIDTH SLIDER */}
      {showStrokeWidth && (
        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            <span>Stroke Width</span>
            <span className="font-mono text-xs font-bold text-neutral-600 dark:text-neutral-400">
              {style.strokeWidth}px
            </span>
          </div>
          <input
            type="range"
            min="1"
            max="20"
            value={style.strokeWidth}
            onChange={(e) => onChangeStyle({ strokeWidth: parseInt(e.target.value) })}
            className="w-full accent-blue-600 h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg cursor-pointer"
          />
        </div>
      )}

      {/* STROKE STYLE (Line Pattern) */}
      {showStrokeStyle && (
        <div className="flex flex-col gap-1.5">
          <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            Line Pattern
          </label>
          <div className="flex bg-neutral-100 dark:bg-neutral-950 p-1 rounded-xl">
            {(['solid', 'dashed', 'dotted'] as StrokeStyle[]).map((s) => (
              <button
                key={s}
                onClick={() => onChangeStyle({ strokeStyle: s })}
                className={`flex-1 text-xs font-semibold py-1.5 rounded-lg capitalize transition-all ${
                  style.strokeStyle === s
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

      {/* OPACITY SLIDER */}
      {showOpacity && (
        <div className="flex flex-col gap-1.5 pt-1.5 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
            <span>Opacity</span>
            <span className="font-mono text-xs font-bold text-neutral-600 dark:text-neutral-400">
              {Math.round(style.opacity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min="0.1"
            max="1.0"
            step="0.05"
            value={style.opacity}
            onChange={(e) => onChangeStyle({ opacity: parseFloat(e.target.value) })}
            className="w-full accent-blue-600 h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg cursor-pointer"
          />
        </div>
      )}

      {/* TEXT FONTS (Font Size & Family) */}
      {showTextFont && (
        <div className="flex flex-col gap-3 pt-1.5 border-t border-neutral-100 dark:border-neutral-800">
          <div className="flex flex-col gap-1.5">
            <div className="flex justify-between items-center text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              <span>Font Size</span>
              <span className="font-mono text-xs font-bold text-neutral-600 dark:text-neutral-400">
                {style.fontSize}px
              </span>
            </div>
            <input
              type="range"
              min="12"
              max="72"
              step="4"
              value={style.fontSize}
              onChange={(e) => onChangeStyle({ fontSize: parseInt(e.target.value) })}
              className="w-full accent-blue-600 h-1.5 bg-neutral-200 dark:bg-neutral-800 rounded-lg cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-bold uppercase tracking-wide text-neutral-400 dark:text-neutral-500">
              Font Family
            </label>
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
                  className={`flex-1 text-xs py-1.5 rounded-lg transition-all ${
                    style.fontFamily === font
                      ? 'bg-white dark:bg-neutral-800 shadow text-neutral-900 dark:text-white font-bold'
                      : 'text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                  }`}
                >
                  {font}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* LOCK TOOL BUTTON */}
      <div className="flex flex-col gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800 shrink-0">
        <button
          onClick={onToggleLock}
          className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all duration-150 cursor-pointer ${
            isLocked
              ? 'bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-900 text-blue-600 dark:text-blue-400'
              : 'bg-transparent border-neutral-200 dark:border-neutral-800 text-neutral-600 dark:text-neutral-400 hover:bg-neutral-50 dark:hover:bg-neutral-800/50'
          }`}
          title="Keep tool active after drawing once"
        >
          <div className="flex items-center gap-2">
            {isLocked ? <Lock size={13} className="text-blue-500" /> : <Unlock size={13} />}
            <span>Lock Tool (Sticky)</span>
          </div>
          <span className="text-[10px] font-medium opacity-60">Db-click shortcut</span>
        </button>

        {/* SET AS DEFAULT & RESET SETTINGS */}
        <div className="flex gap-2 shrink-0">
          <button
            onClick={handleSetDefault}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 transition cursor-pointer shadow-sm"
          >
            {isSaved ? (
              <span className="text-green-600 dark:text-green-400 font-bold">✓ Saved</span>
            ) : (
              <>
                <Star size={13} className="text-amber-500 fill-amber-500" />
                <span>Set Default</span>
              </>
            )}
          </button>

          <button
            onClick={handleResetSettings}
            className="flex-1 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl border border-neutral-200 dark:border-neutral-800 text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900/50 transition cursor-pointer shadow-sm"
          >
            <RotateCcw size={13} />
            <span>Reset</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
