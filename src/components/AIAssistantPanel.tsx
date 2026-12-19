import React, { useState } from 'react';
import { BookOpen, FileSpreadsheet, Loader2, Sigma, Sparkles, Wand2 } from 'lucide-react';
import { BoardObject, WhiteboardDocument } from '../types/whiteboard';
import { createId } from '../utils/boardState';

interface AIAssistantPanelProps {
  document: WhiteboardDocument;
  onInsertObject: (obj: BoardObject) => void;
  getCanvasSnapshotBase64: () => string | null;
}

interface LessonSummaryResult {
  summaryTitle: string;
  overview: string;
  keyConcepts: string[];
  formulas: { label: string; latex: string }[];
  studyQuestions?: string[];
}

export const AIAssistantPanel: React.FC<AIAssistantPanelProps> = ({
  document,
  onInsertObject,
  getCanvasSnapshotBase64,
}) => {
  const [diagramPrompt, setDiagramPrompt] = useState('Draw a labeled plant cell with organelles');
  const [questionTopic, setQuestionTopic] = useState('Quadratic equations and vertex form');
  const [questionCount, setQuestionCount] = useState(4);
  const [loadingAction, setLoadingAction] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [summaryResult, setSummaryResult] = useState<LessonSummaryResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const callEndpoint = async <T,>(url: string, body: unknown, actionName: string): Promise<T | null> => {
    setLoadingAction(actionName);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || `Request failed (${res.status})`);
      }
      return data as T;
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI request failed');
      return null;
    } finally {
      setLoadingAction(null);
    }
  };

  const handleGenerateDiagram = async () => {
    const data = await callEndpoint<{
      title: string;
      tags: string[];
      width: number;
      height: number;
      svgMarkup: string;
    }>('/api/ai/generate-diagram', { prompt: diagramPrompt }, 'diagram');

    if (data?.svgMarkup) {
      onInsertObject({
        id: createId('diagram'),
        type: 'diagram',
        layer: 0,
        x: 160,
        y: 160,
        width: data.width,
        height: data.height,
        rotation: 0,
        createdAt: Date.now(),
        author: 'AI Diagram Generator',
        style: { color: '#0f172a', size: 1, opacity: 1 },
        tags: [...(data.tags || []), 'ai'],
        label: data.title,
        svgMarkup: data.svgMarkup,
      });
      setStatusMsg(`Inserted "${data.title}" diagram onto the active slide.`);
    }
  };

  const handleGenerateQuestions = async () => {
    const data = await callEndpoint<{
      heading: string;
      problems: { question: string; latex?: string; answer: string }[];
    }>('/api/ai/generate-questions', { topic: questionTopic, count: questionCount }, 'questions');

    if (data?.problems?.length) {
      const formatted = [
        data.heading || questionTopic,
        '',
        ...data.problems.map((p, idx) => `${idx + 1}. ${p.question}${p.latex ? ` [${p.latex}]` : ''}`),
      ].join('\n');

      onInsertObject({
        id: createId('callout'),
        type: 'sticky',
        layer: 0,
        x: 140,
        y: 150,
        width: 440,
        height: Math.min(420, 90 + data.problems.length * 52),
        rotation: 0,
        createdAt: Date.now(),
        author: 'AI Question Generator',
        style: { color: '#0f172a', fillColor: '#eff6ff', size: 1.5, opacity: 1, fontSize: 13 },
        tags: ['practice', 'ai'],
        label: data.heading || 'Practice Problems',
        text: formatted,
      });
      setStatusMsg(`Added ${data.problems.length} practice problems onto the board.`);
    }
  };

  const handleHandwritingToLatex = async () => {
    const snapshot = getCanvasSnapshotBase64();
    if (!snapshot) {
      setErrorMsg('Canvas snapshot unavailable.');
      return;
    }
    const data = await callEndpoint<{ latex: string; explanation?: string }>(
      '/api/ai/handwriting-to-math',
      { imageBase64: snapshot },
      'handwriting'
    );
    if (data?.latex) {
      onInsertObject({
        id: createId('math'),
        type: 'math',
        layer: 0,
        x: 200,
        y: 200,
        width: 420,
        height: 96,
        rotation: 0,
        createdAt: Date.now(),
        author: 'AI Math OCR',
        style: { color: '#0f172a', size: 2, opacity: 1, fontSize: 20 },
        tags: ['math', 'ai-ocr'],
        label: data.explanation || 'Transcribed Equation',
        latex: data.latex,
      });
      setStatusMsg('Converted handwritten ink into a KaTeX equation on the board.');
    }
  };

  const handleSummarizeLesson = async () => {
    const summaryText = document.pages
      .map((p) => {
        const lines = p.objects
          .map((o) => o.text || o.latex || o.computedFormatted || o.label)
          .filter(Boolean);
        return `Slide: ${p.title}\n${lines.map((l) => `- ${l}`).join('\n')}`;
      })
      .join('\n\n');

    const data = await callEndpoint<LessonSummaryResult>(
      '/api/ai/summarize-lesson',
      { title: document.title, boardContent: summaryText },
      'summary'
    );
    if (data) {
      setSummaryResult(data);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-y-auto divide-y divide-slate-200 dark:divide-slate-800">
      <div className="p-3">
        <div className="flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            AI Teaching Assistants
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Generate editable vector diagrams, practice sets, LaTeX OCR, and end-of-class revision notes.
        </p>

        {errorMsg && (
          <div className="mt-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/50 p-2.5 text-xs text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}
        {statusMsg && (
          <div className="mt-2.5 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/50 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}
      </div>

      {/* 1. Smart SVG Diagram Generator */}
      <section className="p-3 space-y-2">
        <label htmlFor="ai-diagram-prompt" className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <Wand2 className="w-3.5 h-3.5 text-blue-600" />
          Smart SVG Diagram Generator
        </label>
        <textarea
          id="ai-diagram-prompt"
          rows={2}
          value={diagramPrompt}
          onChange={(e) => setDiagramPrompt(e.target.value)}
          className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
        />
        <button
          type="button"
          disabled={loadingAction !== null}
          onClick={() => void handleGenerateDiagram()}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
        >
          {loadingAction === 'diagram' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Generate &amp; Place SVG Diagram
        </button>
      </section>

      {/* 2. Practice Problem Generator */}
      <section className="p-3 space-y-2">
        <label htmlFor="ai-question-topic" className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
          <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
          Practice Question Generator
        </label>
        <div className="flex gap-1.5">
          <input
            id="ai-question-topic"
            type="text"
            value={questionTopic}
            onChange={(e) => setQuestionTopic(e.target.value)}
            className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          />
          <select
            aria-label="Number of practice problems"
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
            className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-900 dark:text-slate-100"
          >
            <option value={3}>3</option>
            <option value={4}>4</option>
            <option value={5}>5</option>
          </select>
        </div>
        <button
          type="button"
          disabled={loadingAction !== null}
          onClick={() => void handleGenerateQuestions()}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
        >
          {loadingAction === 'questions' && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
          Generate Problems on Board
        </button>
      </section>

      {/* 3. Handwriting-to-LaTeX & Instant Lesson Summary */}
      <section className="p-3 space-y-2">
        <button
          type="button"
          disabled={loadingAction !== null}
          onClick={() => void handleHandwritingToLatex()}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
        >
          {loadingAction === 'handwriting' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Sigma className="w-3.5 h-3.5" />
          )}
          Convert Board Ink to LaTeX
        </button>

        <button
          type="button"
          disabled={loadingAction !== null}
          onClick={() => void handleSummarizeLesson()}
          className="w-full flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 py-1.5 text-xs font-semibold text-white dark:text-slate-900 disabled:opacity-50"
        >
          {loadingAction === 'summary' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <BookOpen className="w-3.5 h-3.5" />
          )}
          Generate Instant Lesson Summary
        </button>

        {summaryResult && (
          <div className="mt-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2 text-xs">
            <h4 className="font-semibold text-slate-900 dark:text-slate-100">
              {summaryResult.summaryTitle}
            </h4>
            <p className="text-slate-600 dark:text-slate-300">{summaryResult.overview}</p>
            {summaryResult.keyConcepts?.length > 0 && (
              <ul className="list-disc list-inside space-y-0.5 text-slate-700 dark:text-slate-300">
                {summaryResult.keyConcepts.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => {
                const body = [
                  summaryResult.summaryTitle,
                  summaryResult.overview,
                  '',
                  ...summaryResult.keyConcepts.map((c) => `• ${c}`),
                ].join('\n');
                onInsertObject({
                  id: createId('sticky'),
                  type: 'sticky',
                  layer: 0,
                  x: 120,
                  y: 120,
                  width: 460,
                  height: 260,
                  rotation: 0,
                  createdAt: Date.now(),
                  author: 'AI Summary',
                  style: { color: '#0f172a', fillColor: '#f8fafc', size: 1.5, opacity: 1, fontSize: 13 },
                  tags: ['summary', 'revision'],
                  label: summaryResult.summaryTitle,
                  text: body,
                });
              }}
              className="w-full rounded border border-blue-500 py-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950"
            >
              Insert Summary Card onto Slide
            </button>
          </div>
        )}
      </section>
    </div>
  );
};
