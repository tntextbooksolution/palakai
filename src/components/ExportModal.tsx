import React, { useState } from 'react';
import { Check, Copy, Download, FileCode2, FileJson, FileSpreadsheet, FileText, Image as ImageIcon, X } from 'lucide-react';
import { BoardPage, ThemeMode, WhiteboardDocument } from '../types/whiteboard';
import { renderPageSnapshotDataUrl } from '../utils/canvasRenderer';
import { exportAnnotationsToCSV, exportAnnotationsToTXT } from '../utils/geometryEngine';
import { exportDocumentToPDF, exportPageToSVG } from '../utils/pdfAndExport';
import { triggerFileDownload } from '../utils/storage';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  document: WhiteboardDocument;
  activePage: BoardPage;
  themeMode: ThemeMode;
  roomId: string;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  open,
  onClose,
  document,
  activePage,
  themeMode,
  roomId,
}) => {
  const [busy, setBusy] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  if (!open) return null;

  const baseName = document.title.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'slateboard_lesson';

  const handleExportPDF = async () => {
    setBusy('pdf');
    try {
      const pdfBytes = await exportDocumentToPDF(document, (page) =>
        renderPageSnapshotDataUrl(page, themeMode)
      );
      const copy = new Uint8Array(pdfBytes);
      triggerFileDownload(new Blob([copy], { type: 'application/pdf' }), `${baseName}.pdf`);
    } finally {
      setBusy(null);
    }
  };

  const handleExportPNG = async () => {
    setBusy('png');
    try {
      const dataUrl = await renderPageSnapshotDataUrl(activePage, themeMode);
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      triggerFileDownload(blob, `${baseName}_${activePage.title.replace(/\s+/g, '_')}.png`);
    } finally {
      setBusy(null);
    }
  };

  const handleExportSVG = async () => {
    setBusy('svg');
    try {
      const svg = await exportPageToSVG(activePage, themeMode);
      triggerFileDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${baseName}.svg`);
    } finally {
      setBusy(null);
    }
  };

  const handleExportJSON = () => {
    triggerFileDownload(
      new Blob([JSON.stringify(document, null, 2)], { type: 'application/json' }),
      `${baseName}.slateboard.json`
    );
  };

  const handleCopyShareLink = () => {
    const url = new URL(window.location.href);
    url.searchParams.set('room', roomId);
    url.searchParams.set('role', 'student');
    void navigator.clipboard?.writeText(url.toString());
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-modal-title"
        className="w-full max-w-md rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
          <h3 id="export-modal-title" className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Export &amp; Share Lesson
          </h3>
          <button
            type="button"
            aria-label="Close export dialog"
            onClick={onClose}
            className="rounded-md p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleExportPDF()}
            className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-blue-500 transition-colors"
          >
            <Download className="w-4 h-4 text-blue-600 mb-1.5" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {busy === 'pdf' ? 'Building PDF...' : 'Multi-Page PDF'}
            </span>
            <span className="text-[11px] text-slate-500">{document.pages.length} slides bundled</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleExportPNG()}
            className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-blue-500 transition-colors"
          >
            <ImageIcon className="w-4 h-4 text-emerald-600 mb-1.5" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {busy === 'png' ? 'Rendering...' : 'High-Res PNG'}
            </span>
            <span className="text-[11px] text-slate-500">Current active slide</span>
          </button>

          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void handleExportSVG()}
            className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-blue-500 transition-colors"
          >
            <FileCode2 className="w-4 h-4 text-amber-600 mb-1.5" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              {busy === 'svg' ? 'Rendering SVG...' : 'Vector SVG'}
            </span>
            <span className="text-[11px] text-slate-500">Scalable crisp geometry &amp; math</span>
          </button>

          <button
            type="button"
            onClick={handleExportJSON}
            className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-blue-500 transition-colors"
          >
            <FileJson className="w-4 h-4 text-slate-600 dark:text-slate-300 mb-1.5" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Board JSON
            </span>
            <span className="text-[11px] text-slate-500">Editable vector archive</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const csv = exportAnnotationsToCSV(document.pages);
              triggerFileDownload(new Blob([csv], { type: 'text/csv' }), `${baseName}_takeoffs.csv`);
            }}
            className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-blue-500 transition-colors"
          >
            <FileSpreadsheet className="w-4 h-4 text-sky-600 mb-1.5" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Takeoffs CSV
            </span>
            <span className="text-[11px] text-slate-500">Measurements &amp; tags</span>
          </button>

          <button
            type="button"
            onClick={() => {
              const txt = exportAnnotationsToTXT(document.title, document.pages);
              triggerFileDownload(new Blob([txt], { type: 'text/plain' }), `${baseName}_annotations.txt`);
            }}
            className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 p-3 text-left hover:border-blue-500 transition-colors"
          >
            <FileText className="w-4 h-4 text-slate-600 dark:text-slate-300 mb-1.5" />
            <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Annotations TXT
            </span>
            <span className="text-[11px] text-slate-500">Plain-text summary log</span>
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Live Room Link · <span className="font-mono text-slate-800 dark:text-slate-200">{roomId}</span>
          </div>
          <button
            type="button"
            onClick={handleCopyShareLink}
            className="flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-white dark:text-slate-900"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Link Copied' : 'Copy Share Link'}
          </button>
        </div>
      </div>
    </div>
  );
};
