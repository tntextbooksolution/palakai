import React, { useMemo, useState } from 'react';
import { Download, Search, Trash2, Crosshair } from 'lucide-react';
import { BoardObject, BoardPage } from '../types/whiteboard';
import {
  exportAnnotationsToCSV,
  exportAnnotationsToTXT,
  formatArea,
  formatLength,
} from '../utils/geometryEngine';
import { triggerFileDownload } from '../utils/storage';

interface AnnotationHistoryPanelProps {
  docTitle: string;
  pages: BoardPage[];
  activePage: BoardPage;
  selectedIds: string[];
  onFocusObject: (pageId: string, obj: BoardObject) => void;
  onDeleteObject: (pageId: string, objectId: string) => void;
}

type HistoryFilter = 'all' | 'measurements' | 'review' | 'stem';

export const AnnotationHistoryPanel: React.FC<AnnotationHistoryPanelProps> = ({
  docTitle,
  pages,
  activePage,
  selectedIds,
  onFocusObject,
  onDeleteObject,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<HistoryFilter>('all');

  const entries = useMemo(() => {
    const all: { page: BoardPage; obj: BoardObject }[] = [];
    for (const page of pages) {
      for (const obj of page.objects) {
        all.push({ page, obj });
      }
    }
    return all
      .filter(({ obj }) => {
        if (filter === 'measurements') {
          return obj.type.startsWith('measurement_');
        }
        if (filter === 'review') {
          return ['callout', 'cloud', 'sticky', 'highlighter', 'redaction', 'underline', 'strikethrough', 'text'].includes(
            obj.type
          );
        }
        if (filter === 'stem') {
          return ['math', 'graph', 'diagram'].includes(obj.type);
        }
        return true;
      })
      .filter(({ page, obj }) => {
        if (!query.trim()) return true;
        const q = query.toLowerCase();
        return (
          (obj.label || '').toLowerCase().includes(q) ||
          (obj.text || '').toLowerCase().includes(q) ||
          (obj.latex || '').toLowerCase().includes(q) ||
          obj.type.toLowerCase().includes(q) ||
          obj.tags.some((t) => t.toLowerCase().includes(q)) ||
          page.title.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.obj.createdAt - a.obj.createdAt);
  }, [pages, filter, query]);

  const takeoffTotals = useMemo(() => {
    let totalLen = 0;
    let totalArea = 0;
    let measCount = 0;
    for (const obj of activePage.objects) {
      if ((obj.type === 'measurement_length' || obj.type === 'measurement_polylength') && obj.computedValue) {
        totalLen += obj.computedValue;
        measCount++;
      } else if (obj.type === 'measurement_area' && obj.computedValue) {
        totalArea += obj.computedValue;
        measCount++;
      }
    }
    return { totalLen, totalArea, measCount };
  }, [activePage]);

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Annotation History
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                const csv = exportAnnotationsToCSV(pages);
                triggerFileDownload(new Blob([csv], { type: 'text/csv' }), `${docTitle.replace(/\s+/g, '_')}_takeoffs.csv`);
              }}
              className="flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3 h-3" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => {
                const txt = exportAnnotationsToTXT(docTitle, pages);
                triggerFileDownload(new Blob([txt], { type: 'text/plain' }), `${docTitle.replace(/\s+/g, '_')}_notes.txt`);
              }}
              className="flex items-center gap-1 rounded border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3 h-3" />
              TXT
            </button>
          </div>
        </div>

        {/* Live Active Page Takeoff Totals */}
        <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 dark:bg-slate-800/70 p-2.5 text-xs">
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Linear Total</div>
            <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {formatLength(takeoffTotals.totalLen, activePage.scale.unit)}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">Area Total</div>
            <div className="font-mono font-semibold tabular-nums text-slate-900 dark:text-slate-100 mt-0.5">
              {formatArea(takeoffTotals.totalArea, activePage.scale.unit)}
            </div>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search annotations and takeoffs"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by label, text, or tag..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        {/* Filter Segmented Control */}
        <div className="grid grid-cols-4 gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
          {(
            [
              ['all', 'All'],
              ['measurements', 'Takeoffs'],
              ['review', 'Review'],
              ['stem', 'STEM'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`rounded py-1 font-medium transition-colors ${
                filter === id
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Live Entries List */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
        {entries.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500 dark:text-slate-400">
            No matching annotations yet. Draw, measure, or insert markups on the board to track them here.
          </div>
        ) : (
          entries.map(({ page, obj }) => {
            const isSel = selectedIds.includes(obj.id);
            const summary = obj.label || obj.text || obj.latex || obj.type.replace('_', ' ');
            return (
              <div
                key={obj.id}
                className={`px-3 py-2.5 flex items-start justify-between gap-2 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                  isSel ? 'bg-blue-50/70 dark:bg-blue-950/30' : ''
                }`}
              >
                <button
                  type="button"
                  onClick={() => onFocusObject(page.id, obj)}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                      {summary}
                    </span>
                    {obj.computedFormatted && (
                      <span className="font-mono text-[11px] font-semibold tabular-nums text-blue-600 dark:text-blue-400 shrink-0">
                        {obj.computedFormatted}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    <span>{obj.type.replace('measurement_', '')}</span>
                    <span aria-hidden="true">·</span>
                    <span className="truncate">{page.title}</span>
                    {obj.tags.length > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{obj.tags.join(', ')}</span>
                      </>
                    )}
                  </div>
                </button>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Locate ${summary}`}
                    onClick={() => onFocusObject(page.id, obj)}
                    className="rounded p-1 text-slate-400 hover:text-blue-600"
                    title="Focus on canvas"
                  >
                    <Crosshair className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete ${summary}`}
                    onClick={() => onDeleteObject(page.id, obj.id)}
                    className="rounded p-1 text-slate-400 hover:text-red-600"
                    title="Delete markup"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
