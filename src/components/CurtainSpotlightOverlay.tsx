import React, { useRef } from 'react';
import { Eye, EyeOff, GripHorizontal, X } from 'lucide-react';
import { CurtainState } from '../types/whiteboard';

interface CurtainSpotlightOverlayProps {
  curtain: CurtainState;
  onChange: (updater: (prev: CurtainState) => CurtainState) => void;
}

export const CurtainSpotlightOverlay: React.FC<CurtainSpotlightOverlayProps> = ({
  curtain,
  onChange,
}) => {
  const dragRef = useRef<{
    mode: 'move' | 'resize';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origW: number;
    origH: number;
  } | null>(null);

  if (!curtain.enabled) return null;

  const onPointerDown = (e: React.PointerEvent, mode: 'move' | 'resize') => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: curtain.x,
      origY: curtain.y,
      origW: curtain.width,
      origH: curtain.height,
    };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    e.stopPropagation();
    const dx = e.clientX - d.startX;
    const dy = e.clientY - d.startY;
    onChange((prev) =>
      d.mode === 'move'
        ? { ...prev, x: Math.max(0, d.origX + dx), y: Math.max(0, d.origY + dy) }
        : {
            ...prev,
            width: Math.max(180, d.origW + dx),
            height: Math.max(120, d.origH + dy),
          }
    );
  };

  const onPointerUp = () => {
    dragRef.current = null;
  };

  if (curtain.mode === 'curtain') {
    return (
      <div
        data-testid="presentation-curtain"
        style={{
          left: curtain.x,
          top: curtain.y,
          width: curtain.width,
          height: curtain.height,
        }}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        className="absolute z-30 rounded-lg border-2 border-slate-700 bg-slate-900/95 shadow-xl flex flex-col justify-between select-none"
      >
        <div
          onPointerDown={(e) => onPointerDown(e, 'move')}
          className="flex items-center justify-between px-3 py-2 border-b border-slate-800 cursor-grab active:cursor-grabbing text-slate-200 text-xs font-medium"
        >
          <span className="flex items-center gap-1.5">
            <GripHorizontal className="w-3.5 h-3.5 text-slate-400" />
            Reveal Shade — Drag to uncover
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onChange((p) => ({ ...p, mode: 'spotlight' }))}
              className="rounded bg-slate-800 px-2 py-0.5 text-[11px] hover:bg-slate-700 flex items-center gap-1"
            >
              <Eye className="w-3 h-3" />
              Spotlight
            </button>
            <button
              type="button"
              aria-label="Hide reveal shade"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => onChange((p) => ({ ...p, enabled: false }))}
              className="rounded p-1 hover:bg-slate-800"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
        <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
          Hidden answer area
        </div>
        <div
          onPointerDown={(e) => onPointerDown(e, 'resize')}
          title="Drag corner to resize shade"
          className="self-end w-5 h-5 cursor-nwse-resize flex items-center justify-center text-slate-400 text-xs"
        >
          ◢
        </div>
      </div>
    );
  }

  // Spotlight Mode (dims everything outside the draggable spotlight window)
  return (
    <div
      data-testid="presentation-spotlight"
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
    >
      <div
        style={{
          left: curtain.x,
          top: curtain.y,
          width: curtain.width,
          height: curtain.height,
          boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.72)',
        }}
        className="pointer-events-auto absolute rounded-xl border-2 border-sky-400"
      >
        <div
          onPointerDown={(e) => onPointerDown(e, 'move')}
          className="absolute -top-8 left-0 flex items-center gap-2 rounded-md bg-slate-900/95 border border-slate-700 px-2.5 py-1 text-xs text-white cursor-grab active:cursor-grabbing whitespace-nowrap"
        >
          <GripHorizontal className="w-3.5 h-3.5 text-sky-400" />
          <span>Spotlight</span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onChange((p) => ({ ...p, mode: 'curtain' }))}
            className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] hover:bg-slate-700 flex items-center gap-1"
          >
            <EyeOff className="w-3 h-3" />
            Curtain
          </button>
          <button
            type="button"
            aria-label="Close spotlight"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => onChange((p) => ({ ...p, enabled: false }))}
            className="rounded p-0.5 hover:bg-slate-800"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div
          onPointerDown={(e) => onPointerDown(e, 'resize')}
          className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full bg-sky-500 border-2 border-white cursor-nwse-resize"
        />
      </div>
    </div>
  );
};
