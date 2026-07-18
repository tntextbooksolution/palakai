import React, { useState, useEffect } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  MousePointer2,
  Hand,
  Pen,
  Pencil,
  Highlighter,
  Sparkles,
  Eraser,
  Minus,
  ArrowUpRight,
  Square,
  Circle,
  Triangle,
  Diamond,
  Type,
  StickyNote,
} from 'lucide-react';
import { ToolType, ElementStyle } from '../types';
import ToolPopover from './ToolPopover';

interface ToolbarProps {
  activeTool: ToolType;
  setActiveTool: (tool: ToolType) => void;
  lockedTools: string[];
  toggleToolLock: (tool: ToolType) => void;
  defaultStyle: ElementStyle;
  onChangeStyle: (newStyle: Partial<ElementStyle>) => void;
}

const DRAWING_TOOLS: ToolType[] = [
  'pen',
  'pencil',
  'highlighter',
  'laser',
  'line',
  'arrow',
  'rectangle',
  'circle',
  'triangle',
  'diamond',
  'text',
  'sticky',
];

export default function Toolbar({
  activeTool,
  setActiveTool,
  lockedTools,
  toggleToolLock,
  defaultStyle,
  onChangeStyle,
}: ToolbarProps) {
  const [openPopover, setOpenPopover] = useState<ToolType | null>(null);

  const isDrawingTool = (tool: ToolType): boolean => {
    return DRAWING_TOOLS.includes(tool);
  };

  // Close popover on ESC
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenPopover(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // When activeTool changes from outside (e.g. keyboard shortcuts), keep popover in sync
  useEffect(() => {
    if (isDrawingTool(activeTool)) {
      setOpenPopover(activeTool);
    } else {
      setOpenPopover(null);
    }
  }, [activeTool]);

  const handleToolClick = (toolId: ToolType) => {
    if (activeTool === toolId) {
      if (isDrawingTool(toolId)) {
        setOpenPopover((prev) => (prev === toolId ? null : toolId));
      }
    } else {
      setActiveTool(toolId);
      if (isDrawingTool(toolId)) {
        setOpenPopover(toolId);
      } else {
        setOpenPopover(null);
      }
    }
  };

  const handleToolDoubleClick = (toolId: ToolType) => {
    if (isDrawingTool(toolId)) {
      toggleToolLock(toolId);
    }
  };

  const tools = [
    { id: 'select', icon: MousePointer2, label: 'Select', shortcut: 'V' },
    { id: 'pan', icon: Hand, label: 'Pan', shortcut: 'Space' },
    { id: 'pen', icon: Pen, label: 'Pen', shortcut: 'P' },
    { id: 'pencil', icon: Pencil, label: 'Pencil', shortcut: 'Shift+P' },
    { id: 'highlighter', icon: Highlighter, label: 'Highlighter', shortcut: 'H' },
    { id: 'laser', icon: Sparkles, label: 'Laser Pointer', shortcut: 'K' },
    { id: 'eraser', icon: Eraser, label: 'Eraser', shortcut: 'E' },
    { id: 'line', icon: Minus, label: 'Line', shortcut: 'L' },
    { id: 'arrow', icon: ArrowUpRight, label: 'Arrow', shortcut: 'A' },
    { id: 'rectangle', icon: Square, label: 'Rectangle', shortcut: 'R' },
    { id: 'circle', icon: Circle, label: 'Circle', shortcut: 'O' },
    { id: 'triangle', icon: Triangle, label: 'Triangle', shortcut: 'Shift+T' },
    { id: 'diamond', icon: Diamond, label: 'Diamond', shortcut: 'D' },
    { id: 'text', icon: Type, label: 'Text', shortcut: 'T' },
    { id: 'sticky', icon: StickyNote, label: 'Sticky Note', shortcut: 'N' },
  ] as const;

  return (
    <div className="relative">
      <div className="fixed top-16 md:top-1/2 left-1/2 md:left-6 -translate-x-1/2 md:-translate-x-0 md:-translate-y-1/2 z-40 max-w-[95vw] md:max-w-none overflow-x-auto md:overflow-visible scrollbar-none flex flex-row md:flex-col items-center gap-1.5 p-1.5 glass-panel rounded-2xl shadow-xl select-none">
        {tools.map((tool) => {
          const Icon = tool.icon;
          const isActive = activeTool === tool.id;
          const isLocked = lockedTools.includes(tool.id);

          return (
            <button
              key={tool.id}
              id={`tool-${tool.id}`}
              onClick={() => handleToolClick(tool.id)}
              onDoubleClick={() => handleToolDoubleClick(tool.id)}
              className={`relative group flex items-center justify-center w-10 h-10 rounded-xl transition-all duration-200 shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-blue-600 text-white shadow-md'
                  : 'text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100/50 dark:hover:bg-neutral-800/50'
              }`}
              title={`${tool.label} (${tool.shortcut})${isLocked ? ' - Locked (Sticky)' : ''}`}
            >
              <Icon size={18} strokeWidth={isActive ? 2.5 : 2} />
              
              {/* Sticky Tool Indicator Badge */}
              {isLocked && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400 dark:bg-amber-500 shadow-sm border border-white dark:border-neutral-900 animate-pulse" />
              )}

              {/* Responsive Tooltip (shows on the right on desktop, below on mobile) */}
              <div className="absolute top-12 md:top-1/2 left-1/2 md:left-14 -translate-x-1/2 md:translate-x-0 md:-translate-y-1/2 pointer-events-none opacity-0 group-hover:opacity-100 transition-all duration-150 transform translate-y-1 md:translate-y-0 md:translate-x-1 group-hover:translate-y-0 group-hover:translate-x-0 z-50 bg-neutral-950/95 dark:bg-white/95 text-white dark:text-neutral-950 text-[10px] font-medium py-1 px-2 rounded-lg whitespace-nowrap shadow-lg border border-white/10 dark:border-black/5 flex items-center gap-1.5">
                <span>{tool.label}</span>
                <kbd className="px-1 py-0.2 text-[9px] bg-neutral-800 dark:bg-neutral-200 text-neutral-400 dark:text-neutral-600 rounded">
                  {tool.shortcut}
                </kbd>
                {isLocked && <span className="text-[9px] text-amber-500">🔒 Locked</span>}
              </div>
            </button>
          );
        })}
      </div>

      {/* Floating settings popover for the active tool */}
      <AnimatePresence>
        {openPopover && isDrawingTool(openPopover) && (
          <ToolPopover
            activeTool={openPopover}
            onClose={() => setOpenPopover(null)}
            style={defaultStyle}
            onChangeStyle={onChangeStyle}
            isLocked={lockedTools.includes(openPopover)}
            onToggleLock={() => toggleToolLock(openPopover)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
