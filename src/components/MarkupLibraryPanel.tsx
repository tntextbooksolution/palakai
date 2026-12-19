import React, { useMemo, useRef, useState } from 'react';
import { Download, Search, Trash2, Upload } from 'lucide-react';
import { BoardObject, MarkupLibraryItem } from '../types/whiteboard';
import { createId } from '../utils/boardState';
import { BUILTIN_MARKUP_LIBRARY } from '../utils/stemLibrary';
import { triggerFileDownload } from '../utils/storage';

interface MarkupLibraryPanelProps {
  customItems: MarkupLibraryItem[];
  onInsertLibraryItem: (obj: BoardObject) => void;
  onDeleteCustomItem: (id: string) => void;
  onImportCustomItems: (items: MarkupLibraryItem[]) => void;
}

export const MarkupLibraryPanel: React.FC<MarkupLibraryPanelProps> = ({
  customItems,
  onInsertLibraryItem,
  onDeleteCustomItem,
  onImportCustomItems,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | 'STEM' | 'Engineering' | 'Stamp' | 'Custom'>('All');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const allItems = useMemo(() => [...customItems, ...BUILTIN_MARKUP_LIBRARY], [customItems]);

  const filtered = useMemo(() => {
    return allItems.filter((item) => {
      if (category !== 'All') {
        if (category === 'Custom') {
          if (item.category !== 'Custom' && item.category !== 'Signature') return false;
        } else if (item.category !== category) {
          return false;
        }
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        item.title.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q)) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [allItems, category, search]);

  const handleInsert = (item: MarkupLibraryItem) => {
    const obj: BoardObject = {
      id: createId(item.type),
      type: item.type,
      layer: 0,
      x: 220,
      y: 180,
      width: item.width,
      height: item.height,
      rotation: 0,
      createdAt: Date.now(),
      author: 'Library',
      style: {
        color: item.style?.color || '#0f172a',
        fillColor: item.style?.fillColor,
        size: item.style?.size || 2,
        opacity: item.style?.opacity ?? 1,
        fontSize: item.style?.fontSize || 15,
      },
      tags: [...item.tags],
      label: item.title,
      svgMarkup: item.svgMarkup,
      text: item.text,
      points: item.points,
    };
    onInsertLibraryItem(obj);
  };

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Markup &amp; STEM Library
          </h2>
          <div className="flex items-center gap-1">
            <input
              ref={fileRef}
              type="file"
              accept=".json"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  const text = await file.text();
                  const parsed = JSON.parse(text) as MarkupLibraryItem[];
                  if (Array.isArray(parsed)) onImportCustomItems(parsed);
                } catch {
                  // ignore malformed import
                }
                e.target.value = '';
              }}
            />
            <button
              type="button"
              title="Import shared markup library JSON"
              aria-label="Import markup library"
              onClick={() => fileRef.current?.click()}
              className="rounded border border-slate-200 dark:border-slate-700 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              title="Export custom markup library JSON"
              aria-label="Export markup library"
              onClick={() => {
                triggerFileDownload(
                  new Blob([JSON.stringify(customItems, null, 2)], { type: 'application/json' }),
                  'slateboard-markup-library.json'
                );
              }}
              className="rounded border border-slate-200 dark:border-slate-700 p-1 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search STEM diagrams and markups"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search diagrams, stamps, tags..."
            className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 pl-8 pr-3 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px] overflow-x-auto">
          {(['All', 'STEM', 'Engineering', 'Stamp', 'Custom'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`flex-1 rounded py-1 px-1.5 font-medium whitespace-nowrap transition-colors ${
                category === cat
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {filtered.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 text-center py-6">
            No items match your filter. Select any object on the board and click the bookmark icon to save it here.
          </p>
        ) : (
          filtered.map((item) => {
            const isCustom = customItems.some((c) => c.id === item.id);
            return (
              <div
                key={item.id}
                className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2.5 hover:border-blue-500 transition-colors"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleInsert(item)}
                    className="flex-1 text-left"
                  >
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {item.category} · {item.tags.slice(0, 3).join(', ')}
                    </div>
                  </button>
                  {isCustom && (
                    <button
                      type="button"
                      aria-label={`Remove ${item.title}`}
                      onClick={() => onDeleteCustomItem(item.id)}
                      className="rounded p-1 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {item.svgMarkup && (
                  <button
                    type="button"
                    onClick={() => handleInsert(item)}
                    className="mt-2 w-full h-24 rounded border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-1.5 flex items-center justify-center overflow-hidden"
                    title={`Insert ${item.title} onto board`}
                  >
                    <img
                      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(item.svgMarkup)}`}
                      alt={item.title}
                      className="max-h-full max-w-full object-contain"
                    />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
