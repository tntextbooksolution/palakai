import React, { useRef } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Crop,
  FilePlus2,
  FileUp,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { BoardPage, ViewMode } from '../types/whiteboard';
import { PAGE_SIZE_PRESETS, PageTemplateId } from '../utils/boardState';

interface DocumentBuilderPanelProps {
  pages: BoardPage[];
  activePageId: string;
  viewMode: ViewMode;
  onChangeViewMode: (mode: ViewMode) => void;
  onSelectPage: (id: string) => void;
  onAddPageFromTemplate: (template: PageTemplateId) => void;
  onResizePage: (id: string, width: number, height: number) => void;
  onResizeAllPages: (width: number, height: number) => void;
  onDuplicatePage: (id: string) => void;
  onDeletePage: (id: string) => void;
  onRotatePage: (id: string) => void;
  onToggleCropPage: (id: string) => void;
  onReorderPage: (fromIndex: number, toIndex: number) => void;
  onImportFiles: (files: FileList) => void;
  importing: boolean;
}

const TEMPLATES: { id: PageTemplateId; name: string; desc: string }[] = [
  { id: 'blank', name: 'Blank Canvas', desc: 'Clean presentation slide' },
  { id: 'ruled', name: 'Ruled Lecture', desc: 'Notebook lines & margin' },
  { id: 'graph', name: 'Graph Sheet', desc: 'Major/minor math grid' },
  { id: 'blueprint', name: 'Blueprint 1:50', desc: 'Calibrated engineering sheet' },
  { id: 'cornell', name: 'Cornell Notes', desc: 'Cues, notes & summary zones' },
];

export const DocumentBuilderPanel: React.FC<DocumentBuilderPanelProps> = ({
  pages,
  activePageId,
  viewMode,
  onChangeViewMode,
  onSelectPage,
  onAddPageFromTemplate,
  onResizePage,
  onResizeAllPages,
  onDuplicatePage,
  onDeletePage,
  onRotatePage,
  onToggleCropPage,
  onReorderPage,
  onImportFiles,
  importing,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const activePage = pages.find((p) => p.id === activePageId) || pages[0];
  const matchedPreset = PAGE_SIZE_PRESETS.find(
    (ps) => ps.width === activePage?.width && ps.height === activePage?.height
  );

  return (
    <div className="flex flex-col h-full">
      <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Document Builder
          </h2>
          <div className="flex rounded-md bg-slate-100 dark:bg-slate-800 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => onChangeViewMode('slide')}
              className={`px-2 py-0.5 rounded font-medium ${
                viewMode === 'slide'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Slides
            </button>
            <button
              type="button"
              onClick={() => onChangeViewMode('scroll')}
              className={`px-2 py-0.5 rounded font-medium ${
                viewMode === 'scroll'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Continuous
            </button>
          </div>
        </div>

        {/* Import PDF / Images / Files */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,image/png,image/jpeg,image/webp,image/svg+xml,.json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            disabled={importing}
            onClick={() => fileInputRef.current?.click()}
            className="w-full flex items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 transition-colors"
          >
            <FileUp className="w-4 h-4" />
            {importing ? 'Importing pages...' : 'Import / Merge PDF, Image, or Board JSON'}
          </button>
        </div>

        {/* Page Size / Aspect Ratio Control */}
        {activePage && (
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label
                htmlFor="page-size-select"
                className="text-[11px] font-medium text-slate-500 dark:text-slate-400"
              >
                Page Size (Aspect Ratio)
              </label>
              <button
                type="button"
                onClick={() => onResizeAllPages(activePage.width, activePage.height)}
                className="text-[10px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
              >
                Apply to all
              </button>
            </div>
            <select
              id="page-size-select"
              value={matchedPreset ? matchedPreset.id : 'custom'}
              onChange={(e) => {
                const preset = PAGE_SIZE_PRESETS.find((ps) => ps.id === e.target.value);
                if (preset) {
                  onResizePage(activePage.id, preset.width, preset.height);
                }
              }}
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1.5 text-xs text-slate-800 dark:text-slate-100"
            >
              {PAGE_SIZE_PRESETS.map((ps) => (
                <option key={ps.id} value={ps.id}>
                  {ps.label}
                </option>
              ))}
              {!matchedPreset && (
                <option value="custom">
                  Custom ({activePage.width}&times;{activePage.height})
                </option>
              )}
            </select>
          </div>
        )}

        {/* New Page From Templates */}
        <div>
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
            Insert Page from Template
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => onAddPageFromTemplate(tpl.id)}
                className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 text-left hover:border-blue-500 transition-colors"
              >
                <span className="flex items-center gap-1 text-xs font-semibold text-slate-800 dark:text-slate-100">
                  <FilePlus2 className="w-3 h-3 text-blue-600 dark:text-blue-400 shrink-0" />
                  {tpl.name}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {tpl.desc}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Page List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span>Pages</span>
          <span className="font-mono tabular-nums">{pages.length} total</span>
        </div>

        {pages.map((page, idx) => {
          const isActive = page.id === activePageId;
          return (
            <div
              key={page.id}
              className={`rounded-lg border p-2.5 transition-colors ${
                isActive
                  ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectPage(page.id)}
                className="w-full text-left"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {page.title}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-500">
                    #{idx + 1}
                  </span>
                </div>
                <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-mono">{page.width}&times;{page.height}</span>
                  <span aria-hidden="true">·</span>
                  <span>{page.objects.length} markups</span>
                  <span aria-hidden="true">·</span>
                  <span>{page.background}</span>
                </div>
              </button>

              <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Move page ${idx + 1} up`}
                    disabled={idx === 0}
                    onClick={() => onReorderPage(idx, idx - 1)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Move page ${idx + 1} down`}
                    disabled={idx === pages.length - 1}
                    onClick={() => onReorderPage(idx, idx + 1)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Rotate page ${idx + 1}`}
                    title="Rotate 90°"
                    onClick={() => onRotatePage(page.id)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Crop margins on page ${idx + 1}`}
                    title="Toggle margin crop frame"
                    onClick={() => onToggleCropPage(page.id)}
                    className={`rounded p-1 hover:bg-slate-100 dark:hover:bg-slate-800 ${
                      page.cropInsets ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  >
                    <Crop className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Duplicate page ${idx + 1}`}
                    title="Duplicate page"
                    onClick={() => onDuplicatePage(page.id)}
                    className="rounded p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    aria-label={`Delete page ${idx + 1}`}
                    disabled={pages.length <= 1}
                    title="Delete page"
                    onClick={() => onDeletePage(page.id)}
                    className="rounded p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 disabled:opacity-30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
