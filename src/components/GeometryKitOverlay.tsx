import React, { useRef } from 'react';
import { RotateCw, X, PenTool } from 'lucide-react';
import { GeometryKitState, ViewportState } from '../types/whiteboard';
import { snapAngle } from '../utils/geometryEngine';

interface GeometryKitOverlayProps {
  kit: GeometryKitState;
  viewport: ViewportState;
  onChange: (updater: (prev: GeometryKitState) => GeometryKitState) => void;
  onTraceRulerLine: (x1: number, y1: number, x2: number, y2: number) => void;
  onTraceCompassArc: (cx: number, cy: number, radius: number) => void;
}

export const GeometryKitOverlay: React.FC<GeometryKitOverlayProps> = ({
  kit,
  viewport,
  onChange,
  onTraceRulerLine,
  onTraceCompassArc,
}) => {
  const dragRef = useRef<{
    tool: 'ruler' | 'protractor' | 'setSquare' | 'compass';
    mode: 'move' | 'rotate' | 'radius';
    startX: number;
    startY: number;
    origX: number;
    origY: number;
    origAngle: number;
    origRadius?: number;
  } | null>(null);

  const handlePointerDown = (
    e: React.PointerEvent,
    tool: 'ruler' | 'protractor' | 'setSquare' | 'compass',
    mode: 'move' | 'rotate' | 'radius'
  ) => {
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const current = kit[tool];
    dragRef.current = {
      tool,
      mode,
      startX: e.clientX,
      startY: e.clientY,
      origX: current.x,
      origY: current.y,
      origAngle: current.angle,
      origRadius: 'radius' in current ? current.radius : undefined,
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    e.stopPropagation();
    const dx = (e.clientX - drag.startX) / viewport.zoom;
    const dy = (e.clientY - drag.startY) / viewport.zoom;

    onChange((prev) => {
      const next = { ...prev };
      if (drag.mode === 'move') {
        next[drag.tool] = {
          ...prev[drag.tool],
          x: Math.round(drag.origX + dx),
          y: Math.round(drag.origY + dy),
        } as never;
      } else if (drag.mode === 'rotate') {
        const rawAngle = drag.origAngle + dx * 0.5;
        const finalAngle = prev.snapAngles ? snapAngle(rawAngle, 5) : Number(rawAngle.toFixed(1));
        next[drag.tool] = {
          ...prev[drag.tool],
          angle: finalAngle,
        } as never;
      } else if (drag.mode === 'radius' && drag.tool === 'compass' && drag.origRadius !== undefined) {
        next.compass = {
          ...prev.compass,
          radius: Math.max(30, Math.min(340, Math.round(drag.origRadius + dx))),
        };
      }
      return next;
    });
  };

  const handlePointerUp = () => {
    dragRef.current = null;
  };

  const toScreen = (wx: number, wy: number) => ({
    left: wx * viewport.zoom + viewport.x,
    top: wy * viewport.zoom + viewport.y,
  });

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden z-20"
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
    >
      {/* VIRTUAL RULER */}
      {kit.ruler.visible && (() => {
        const pos = toScreen(kit.ruler.x, kit.ruler.y);
        const w = kit.ruler.length * viewport.zoom;
        const h = 54 * viewport.zoom;
        const ticks = Math.floor(kit.ruler.length / 10);
        return (
          <div
            data-testid="geometry-ruler"
            style={{
              left: pos.left,
              top: pos.top,
              width: w,
              height: h,
              transform: `rotate(${kit.ruler.angle}deg)`,
              transformOrigin: '0 0',
            }}
            onPointerDown={(e) => handlePointerDown(e, 'ruler', 'move')}
            className="pointer-events-auto absolute rounded border border-sky-400/70 bg-sky-50/85 dark:bg-slate-800/90 shadow-md backdrop-blur-[2px] cursor-grab active:cursor-grabbing select-none"
          >
            <svg className="w-full h-full" viewBox={`0 0 ${kit.ruler.length} 54`} preserveAspectRatio="none">
              {Array.from({ length: ticks + 1 }, (_, i) => {
                const x = i * 10;
                const major = i % 5 === 0;
                return (
                  <g key={i}>
                    <line
                      x1={x}
                      y1={0}
                      x2={x}
                      y2={major ? 18 : 10}
                      stroke="currentColor"
                      className="text-sky-600 dark:text-sky-400"
                      strokeWidth={major ? 1.4 : 0.8}
                    />
                    {major && i > 0 && i < ticks && (
                      <text x={x} y={30} textAnchor="middle" fontSize="9" fill="currentColor" className="text-sky-800 dark:text-sky-200" fontFamily="IBM Plex Mono, monospace">
                        {i / 5}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            <div className="absolute bottom-1 left-2 right-2 flex items-center justify-between text-[10px] font-mono text-sky-900 dark:text-sky-200">
              <span>{kit.ruler.angle}°</span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => {
                    const rad = (kit.ruler.angle * Math.PI) / 180;
                    onTraceRulerLine(
                      kit.ruler.x,
                      kit.ruler.y,
                      kit.ruler.x + Math.cos(rad) * kit.ruler.length,
                      kit.ruler.y + Math.sin(rad) * kit.ruler.length
                    );
                  }}
                  title="Draw line along ruler edge"
                  className="rounded bg-sky-600 px-1.5 py-0.5 text-[10px] font-sans font-medium text-white hover:bg-sky-700 flex items-center gap-0.5"
                >
                  <PenTool className="w-2.5 h-2.5" />
                  Trace
                </button>
                <button
                  type="button"
                  aria-label="Rotate ruler"
                  onPointerDown={(e) => handlePointerDown(e, 'ruler', 'rotate')}
                  className="rounded bg-white/80 dark:bg-slate-700 p-1 text-slate-700 dark:text-slate-200 cursor-ew-resize"
                  title="Drag horizontally to rotate ruler"
                >
                  <RotateCw className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  aria-label="Close ruler"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={() => onChange((p) => ({ ...p, ruler: { ...p.ruler, visible: false } }))}
                  className="rounded bg-white/80 dark:bg-slate-700 p-1 text-slate-700 dark:text-slate-200"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* VIRTUAL PROTRACTOR */}
      {kit.protractor.visible && (() => {
        const pos = toScreen(kit.protractor.x, kit.protractor.y);
        const r = kit.protractor.radius * viewport.zoom;
        return (
          <div
            data-testid="geometry-protractor"
            style={{
              left: pos.left - r,
              top: pos.top - r,
              width: r * 2,
              height: r + 26,
              transform: `rotate(${kit.protractor.angle}deg)`,
              transformOrigin: `${r}px ${r}px`,
            }}
            onPointerDown={(e) => handlePointerDown(e, 'protractor', 'move')}
            className="pointer-events-auto absolute cursor-grab active:cursor-grabbing select-none"
          >
            <svg viewBox="0 0 260 146" className="w-full h-full drop-shadow">
              <path
                d="M 10 130 A 120 120 0 0 1 250 130 Z"
                fill="rgba(239, 246, 255, 0.82)"
                stroke="#2563eb"
                strokeWidth="2"
              />
              <path
                d="M 55 130 A 75 75 0 0 1 205 130"
                fill="none"
                stroke="#93c5fd"
                strokeWidth="1.2"
              />
              {Array.from({ length: 19 }, (_, idx) => {
                const deg = idx * 10;
                const rad = ((180 - deg) * Math.PI) / 180;
                const x1 = 130 + Math.cos(rad) * 120;
                const y1 = 130 - Math.sin(rad) * 120;
                const isMajor = deg % 30 === 0 || deg === 45 || deg === 135;
                const x2 = 130 + Math.cos(rad) * (isMajor ? 102 : 111);
                const y2 = 130 - Math.sin(rad) * (isMajor ? 102 : 111);
                const lx = 130 + Math.cos(rad) * 90;
                const ly = 130 - Math.sin(rad) * 90;
                return (
                  <g key={deg}>
                    <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#1d4ed8" strokeWidth={isMajor ? 1.5 : 0.8} />
                    {deg % 30 === 0 && (
                      <text x={lx} y={ly + 3} textAnchor="middle" fontSize="8.5" fill="#1e3a8a" fontFamily="IBM Plex Mono, monospace">
                        {deg}°
                      </text>
                    )}
                  </g>
                );
              })}
              <circle cx="130" cy="130" r="4" fill="#2563eb" />
            </svg>
            <div className="absolute bottom-0 left-1/2 -translate-x-1/2 flex items-center gap-1 rounded bg-white/95 dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-mono shadow-sm">
              <span>{kit.protractor.angle}°</span>
              <button
                type="button"
                aria-label="Rotate protractor"
                onPointerDown={(e) => handlePointerDown(e, 'protractor', 'rotate')}
                className="p-0.5 text-slate-600 dark:text-slate-300 cursor-ew-resize"
              >
                <RotateCw className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label="Close protractor"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onChange((p) => ({ ...p, protractor: { ...p.protractor, visible: false } }))}
                className="p-0.5 text-slate-600 dark:text-slate-300"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* VIRTUAL SET SQUARE (30-60-90) */}
      {kit.setSquare.visible && (() => {
        const pos = toScreen(kit.setSquare.x, kit.setSquare.y);
        const s = kit.setSquare.size * viewport.zoom;
        return (
          <div
            data-testid="geometry-setsquare"
            style={{
              left: pos.left,
              top: pos.top,
              width: s,
              height: s,
              transform: `rotate(${kit.setSquare.angle}deg)`,
              transformOrigin: '0 0',
            }}
            onPointerDown={(e) => handlePointerDown(e, 'setSquare', 'move')}
            className="pointer-events-auto absolute cursor-grab active:cursor-grabbing select-none"
          >
            <svg viewBox="0 0 200 200" className="w-full h-full drop-shadow">
              <polygon
                points="6,6 194,194 6,194"
                fill="rgba(236, 253, 245, 0.8)"
                stroke="#059669"
                strokeWidth="2.5"
              />
              <polygon points="34,76 124,166 34,166" fill="rgba(255,255,255,0.75)" stroke="#10b981" strokeWidth="1.5" />
              <text x="16" y="186" fontSize="10" fill="#047857" fontFamily="IBM Plex Mono, monospace">90°</text>
              <text x="150" y="186" fontSize="10" fill="#047857" fontFamily="IBM Plex Mono, monospace">45°</text>
            </svg>
            <div className="absolute bottom-1.5 left-1.5 flex items-center gap-1 rounded bg-white/90 dark:bg-slate-800/90 border border-emerald-200 dark:border-slate-700 px-1.5 py-0.5 text-[10px] font-mono">
              <span>{kit.setSquare.angle}°</span>
              <button
                type="button"
                aria-label="Rotate set square"
                onPointerDown={(e) => handlePointerDown(e, 'setSquare', 'rotate')}
                className="p-0.5 cursor-ew-resize"
              >
                <RotateCw className="w-3 h-3" />
              </button>
              <button
                type="button"
                aria-label="Close set square"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onChange((p) => ({ ...p, setSquare: { ...p.setSquare, visible: false } }))}
                className="p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* VIRTUAL COMPASS */}
      {kit.compass.visible && (() => {
        const pos = toScreen(kit.compass.x, kit.compass.y);
        const r = kit.compass.radius * viewport.zoom;
        return (
          <div
            data-testid="geometry-compass"
            style={{ left: pos.left - r, top: pos.top - r, width: r * 2, height: r * 2 }}
            className="pointer-events-none absolute select-none"
          >
            <svg viewBox="0 0 200 200" className="w-full h-full">
              <circle
                cx="100"
                cy="100"
                r="98"
                fill="none"
                stroke="#d97706"
                strokeWidth="1.5"
                strokeDasharray="6 4"
              />
              <line x1="100" y1="100" x2="198" y2="100" stroke="#d97706" strokeWidth="2" />
              <circle cx="100" cy="100" r="5" fill="#d97706" />
            </svg>
            <div
              onPointerDown={(e) => handlePointerDown(e, 'compass', 'move')}
              className="pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center gap-1.5 rounded-md border border-amber-400 bg-white/95 dark:bg-slate-900/95 px-2 py-1 text-[10px] font-mono shadow cursor-grab active:cursor-grabbing whitespace-nowrap"
            >
              <span>r={kit.compass.radius}px</span>
              <button
                type="button"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onTraceCompassArc(kit.compass.x, kit.compass.y, kit.compass.radius)}
                className="rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-sans font-medium text-white hover:bg-amber-700"
              >
                Draw Circle
              </button>
              <button
                type="button"
                aria-label="Adjust compass radius"
                onPointerDown={(e) => handlePointerDown(e, 'compass', 'radius')}
                title="Drag horizontally to change radius"
                className="rounded border border-slate-200 dark:border-slate-700 px-1 py-0.5 cursor-ew-resize"
              >
                ↔
              </button>
              <button
                type="button"
                aria-label="Close compass"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => onChange((p) => ({ ...p, compass: { ...p.compass, visible: false } }))}
                className="p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
