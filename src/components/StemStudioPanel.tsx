import React, { useMemo, useState } from 'react';
import katex from 'katex';
import { Compass, LineChart, Plus, Ruler, Sigma, Trash2, Triangle } from 'lucide-react';
import { BoardObject, GeometryKitState, GraphEquation } from '../types/whiteboard';
import { createId } from '../utils/boardState';
import { validateExpression } from '../utils/mathParser';

interface StemStudioPanelProps {
  geometryKit: GeometryKitState;
  onChangeGeometryKit: (updater: (prev: GeometryKitState) => GeometryKitState) => void;
  onInsertObject: (obj: BoardObject) => void;
}

const LATEX_SNIPPETS = [
  { label: 'Frac', code: '\\frac{a}{b}' },
  { label: 'Integral', code: '\\int_{0}^{\\pi} \\sin(x)\\,dx' },
  { label: 'Sum', code: '\\sum_{n=1}^{\\infty} \\frac{1}{n^2}' },
  { label: 'Sqrt', code: '\\sqrt{b^2 - 4ac}' },
  { label: 'Matrix', code: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
  { label: 'Quadratic', code: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}' },
];

const CURVE_COLORS = ['#2563eb', '#059669', '#dc2626', '#7c3aed', '#d97706'];

export const StemStudioPanel: React.FC<StemStudioPanelProps> = ({
  geometryKit,
  onChangeGeometryKit,
  onInsertObject,
}) => {
  // KaTeX Equation Editor state
  const [latexInput, setLatexInput] = useState('f(x) = \\int_0^x t^2\\,dt = \\frac{x^3}{3}');

  // 2D Coordinate Graph Plotter state
  const [equations, setEquations] = useState<GraphEquation[]>([
    { id: 'plot_1', expression: 'x^2 - 4', color: '#2563eb', visible: true },
    { id: 'plot_2', expression: '2*sin(x)', color: '#059669', visible: true },
  ]);
  const [xMin, setXMin] = useState(-6);
  const [xMax, setXMax] = useState(6);
  const [yMin, setYMin] = useState(-6);
  const [yMax, setYMax] = useState(6);

  const katexPreviewHtml = useMemo(() => {
    try {
      return katex.renderToString(latexInput || '\\;', {
        throwOnError: false,
        displayMode: true,
      });
    } catch {
      return latexInput;
    }
  }, [latexInput]);

  const insertLatex = () => {
    if (!latexInput.trim()) return;
    onInsertObject({
      id: createId('math'),
      type: 'math',
      layer: 0,
      x: 180,
      y: 180,
      width: 420,
      height: 100,
      rotation: 0,
      createdAt: Date.now(),
      author: 'Instructor',
      style: { color: '#0f172a', size: 2, opacity: 1, fontSize: 20 },
      tags: ['math', 'katex'],
      label: `Equation: ${latexInput.slice(0, 28)}`,
      latex: latexInput.trim(),
    });
  };

  const insertGraph = () => {
    const validEqs = equations.filter((eq) => eq.expression.trim() && validateExpression(eq.expression).valid);
    if (validEqs.length === 0) return;
    onInsertObject({
      id: createId('graph'),
      type: 'graph',
      layer: 0,
      x: 140,
      y: 160,
      width: 520,
      height: 360,
      rotation: 0,
      createdAt: Date.now(),
      author: 'Instructor',
      style: { color: '#2563eb', size: 2, opacity: 1 },
      tags: ['stem', 'graph'],
      label: `Graph: ${validEqs.map((e) => e.expression).join(', ')}`,
      graphConfig: {
        equations: validEqs,
        xMin,
        xMax,
        yMin,
        yMax,
        showGrid: true,
      },
    });
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
      {/* 1. Virtual Geometry Kit */}
      <section className="p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Virtual Geometry Kit
          </h2>
          <label className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={geometryKit.snapAngles}
              onChange={(e) =>
                onChangeGeometryKit((p) => ({ ...p, snapAngles: e.target.checked }))
              }
              className="accent-blue-600"
            />
            Snap 15°/45°/90°
          </label>
        </div>

        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            aria-pressed={geometryKit.ruler.visible}
            onClick={() =>
              onChangeGeometryKit((p) => ({
                ...p,
                ruler: { ...p.ruler, visible: !p.ruler.visible },
              }))
            }
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              geometryKit.ruler.visible
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            Ruler
          </button>

          <button
            type="button"
            aria-pressed={geometryKit.protractor.visible}
            onClick={() =>
              onChangeGeometryKit((p) => ({
                ...p,
                protractor: { ...p.protractor, visible: !p.protractor.visible },
              }))
            }
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              geometryKit.protractor.visible
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Protractor
          </button>

          <button
            type="button"
            aria-pressed={geometryKit.setSquare.visible}
            onClick={() =>
              onChangeGeometryKit((p) => ({
                ...p,
                setSquare: { ...p.setSquare, visible: !p.setSquare.visible },
              }))
            }
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              geometryKit.setSquare.visible
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Triangle className="w-3.5 h-3.5" />
            Set Square
          </button>

          <button
            type="button"
            aria-pressed={geometryKit.compass.visible}
            onClick={() =>
              onChangeGeometryKit((p) => ({
                ...p,
                compass: { ...p.compass, visible: !p.compass.visible },
              }))
            }
            className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
              geometryKit.compass.visible
                ? 'border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
                : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Compass
          </button>
        </div>
      </section>

      {/* 2. Native LaTeX / KaTeX Equation Editor */}
      <section className="p-3 space-y-2.5">
        <div className="flex items-center gap-1.5">
          <Sigma className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            KaTeX Equation Editor
          </h3>
        </div>

        <div className="flex flex-wrap gap-1">
          {LATEX_SNIPPETS.map((s) => (
            <button
              key={s.label}
              type="button"
              onClick={() => setLatexInput((prev) => (prev ? `${prev} ${s.code}` : s.code))}
              className="rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-slate-300 hover:border-blue-500"
            >
              {s.label}
            </button>
          ))}
        </div>

        <textarea
          aria-label="LaTeX equation input"
          rows={2}
          value={latexInput}
          onChange={(e) => setLatexInput(e.target.value)}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
        />

        <div
          aria-label="Equation live preview"
          className="min-h-[56px] rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 flex items-center justify-center overflow-x-auto text-slate-900 dark:text-slate-100"
          dangerouslySetInnerHTML={{ __html: katexPreviewHtml }}
        />

        <button
          type="button"
          onClick={insertLatex}
          className="w-full rounded-lg bg-blue-600 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
        >
          Insert Equation on Board
        </button>
      </section>

      {/* 3. Interactive 2D Coordinate Graph Plotter */}
      <section className="p-3 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <LineChart className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              2D Function Plotter
            </h3>
          </div>
          <button
            type="button"
            onClick={() =>
              setEquations((prev) => [
                ...prev,
                {
                  id: createId('eq'),
                  expression: 'cos(x)',
                  color: CURVE_COLORS[prev.length % CURVE_COLORS.length],
                  visible: true,
                },
              ])
            }
            className="flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            <Plus className="w-3 h-3" />
            Add Curve
          </button>
        </div>

        <div className="space-y-1.5">
          {equations.map((eq, idx) => {
            const check = validateExpression(eq.expression);
            return (
              <div key={eq.id} className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <span
                    style={{ backgroundColor: eq.color }}
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                  />
                  <span className="font-mono text-xs text-slate-500">y =</span>
                  <input
                    type="text"
                    aria-label={`Function ${idx + 1} expression`}
                    value={eq.expression}
                    onChange={(e) =>
                      setEquations((prev) =>
                        prev.map((item) =>
                          item.id === eq.id ? { ...item, expression: e.target.value } : item
                        )
                      )
                    }
                    className="flex-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 font-mono text-xs text-slate-900 dark:text-slate-100"
                  />
                  {equations.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove curve ${idx + 1}`}
                      onClick={() => setEquations((prev) => prev.filter((item) => item.id !== eq.id))}
                      className="p-1 text-slate-400 hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                {!check.valid && (
                  <p className="text-[10px] text-red-600 pl-8">{check.error}</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="grid grid-cols-4 gap-1.5 text-[11px]">
          <label className="flex flex-col text-slate-500">
            xMin
            <input
              type="number"
              value={xMin}
              onChange={(e) => setXMin(Number(e.target.value))}
              className="mt-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="flex flex-col text-slate-500">
            xMax
            <input
              type="number"
              value={xMax}
              onChange={(e) => setXMax(Number(e.target.value))}
              className="mt-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="flex flex-col text-slate-500">
            yMin
            <input
              type="number"
              value={yMin}
              onChange={(e) => setYMin(Number(e.target.value))}
              className="mt-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
          <label className="flex flex-col text-slate-500">
            yMax
            <input
              type="number"
              value={yMax}
              onChange={(e) => setYMax(Number(e.target.value))}
              className="mt-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-1.5 py-1 font-mono text-slate-900 dark:text-slate-100"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={insertGraph}
          className="w-full rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 transition-colors"
        >
          Plot Graph on Board
        </button>
      </section>
    </div>
  );
};
