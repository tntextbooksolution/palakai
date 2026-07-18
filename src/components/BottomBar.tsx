import React from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Magnet,
} from 'lucide-react';
import { CanvasState } from '../types';

interface BottomBarProps {
  canvasState: CanvasState;
  setCanvasState: React.Dispatch<React.SetStateAction<CanvasState>>;
  elementsCount: number;
  cursorPos: { x: number; y: number } | null;
}

export default function BottomBar({
  canvasState,
  setCanvasState,
  elementsCount,
  cursorPos,
}: BottomBarProps) {
  const handleZoomOut = () => {
    setCanvasState((prev) => ({
      ...prev,
      zoom: Math.max(0.1, parseFloat((prev.zoom - 0.1).toFixed(2))),
    }));
  };

  const handleZoomIn = () => {
    setCanvasState((prev) => ({
      ...prev,
      zoom: Math.min(5.0, parseFloat((prev.zoom + 0.1).toFixed(2))),
    }));
  };

  const handleZoomReset = () => {
    setCanvasState((prev) => ({
      ...prev,
      zoom: 1.0,
    }));
  };

  const handleToggleGrid = () => {
    setCanvasState((prev) => ({
      ...prev,
      gridEnabled: !prev.gridEnabled,
    }));
  };

  const handleToggleSnap = () => {
    setCanvasState((prev) => ({
      ...prev,
      snapToGrid: !prev.snapToGrid,
    }));
  };

  const handleToggleGridType = () => {
    setCanvasState((prev) => ({
      ...prev,
      gridType: prev.gridType === 'dots' ? 'lines' : 'dots',
    }));
  };

  return (
    <footer className="h-8 shrink-0 bg-neutral-100 dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800 px-4 flex items-center justify-between text-[11px] font-medium text-neutral-500 dark:text-neutral-400 z-50 select-none">
      {/* LEFT SECTION: Status indicator, Coordinates & Object Counts */}
      <div className="flex items-center gap-4">
        <div className="flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />
          <span className="font-semibold text-neutral-600 dark:text-neutral-300">Connected</span>
        </div>
        
        <div className="h-3 w-[1px] bg-neutral-300 dark:bg-neutral-700" />

        <div className="flex items-center gap-1.5 font-mono">
          <span>X: {cursorPos ? Math.round(cursorPos.x) : 0}</span>
          <span>Y: {cursorPos ? Math.round(cursorPos.y) : 0}</span>
        </div>

        <div className="h-3 w-[1px] bg-neutral-300 dark:bg-neutral-700" />

        <div>
          <span>{elementsCount} {elementsCount === 1 ? 'object' : 'objects'}</span>
        </div>
      </div>

      {/* RIGHT SECTION: Grid Settings, Snap and Zoom controls */}
      <div className="flex items-center gap-3">
        {/* Grid and Snap toggles */}
        <div className="flex items-center gap-1">
          {/* Toggle Grid */}
          <button
            onClick={handleToggleGrid}
            className={`p-1 rounded-md transition cursor-pointer ${
              canvasState.gridEnabled
                ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-bold'
                : 'hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-400'
            }`}
            title="Toggle Background Grid"
          >
            <Grid size={11} />
          </button>

          {/* Grid Type Selector */}
          {canvasState.gridEnabled && (
            <button
              onClick={handleToggleGridType}
              className="text-[9px] font-bold px-1 py-0.5 bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-600 dark:text-neutral-300 rounded cursor-pointer transition uppercase"
              title="Change grid style"
            >
              {canvasState.gridType}
            </button>
          )}

          {/* Toggle Snap-To-Grid */}
          <button
            onClick={handleToggleSnap}
            className={`p-1 rounded-md transition cursor-pointer ${
              canvasState.snapToGrid
                ? 'bg-neutral-200 dark:bg-neutral-800 text-neutral-800 dark:text-neutral-200 font-bold'
                : 'hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-400'
            }`}
            title="Toggle Snap to Grid"
          >
            <Magnet size={11} />
          </button>
        </div>

        <div className="h-3 w-[1px] bg-neutral-300 dark:bg-neutral-700" />

        {/* Zoom section */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleZoomOut}
            className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer transition"
            title="Zoom Out"
          >
            <ZoomOut size={11} />
          </button>

          <button
            onClick={handleZoomReset}
            className="px-1.5 py-0.5 text-[10px] font-mono font-bold hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 cursor-pointer rounded transition"
            title="Reset Zoom"
          >
            {Math.round(canvasState.zoom * 100)}%
          </button>

          <button
            onClick={handleZoomIn}
            className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer transition"
            title="Zoom In"
          >
            <ZoomIn size={11} />
          </button>

          <button
            onClick={() => {
              setCanvasState((prev) => ({
                ...prev,
                zoom: 1.0,
                offsetX: window.innerWidth / 2,
                offsetY: window.innerHeight / 2,
              }));
            }}
            className="p-1 rounded hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-500 cursor-pointer transition"
            title="Reset Pan"
          >
            <Maximize2 size={11} />
          </button>
        </div>
      </div>
    </footer>
  );
}
