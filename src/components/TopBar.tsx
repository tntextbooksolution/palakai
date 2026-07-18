import React, { useState, useRef, useEffect } from 'react';
import {
  Undo2,
  Redo2,
  Download,
  Upload,
  Sparkles,
  HelpCircle,
  Sun,
  Moon,
  Trash2,
  ChevronDown,
  FileJson,
  FileImage,
} from 'lucide-react';

interface TopBarProps {
  boardName: string;
  setBoardName: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onImportJSON: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onExportJSON: () => void;
  onExportImage: (format: 'png' | 'jpg' | 'svg') => void;
  theme: 'light' | 'dark';
  setTheme: (theme: 'light' | 'dark') => void;
  onOpenHelp: () => void;
}

export default function TopBar({
  boardName,
  setBoardName,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onClear,
  onImportJSON,
  onExportJSON,
  onExportImage,
  theme,
  setTheme,
  onOpenHelp,
}: TopBarProps) {
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [tempName, setTempName] = useState(boardName);
  const exportRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setTempName(boardName);
  }, [boardName]);

  // Click outside to close export dropdown
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (exportRef.current && !exportRef.current.contains(event.target as Node)) {
        setIsExportOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSaveName = () => {
    setIsEditingName(false);
    const trimmed = tempName.trim();
    if (trimmed) {
      setBoardName(trimmed);
    } else {
      setTempName(boardName);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleSaveName();
    } else if (e.key === 'Escape') {
      setTempName(boardName);
      setIsEditingName(false);
    }
  };

  return (
    <header className="h-14 shrink-0 bg-white dark:bg-neutral-900 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between px-4 z-50 shadow-sm relative select-none">
      {/* LEFT SECTION (Logo + Title + Rename + Clear) */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-extrabold text-lg shadow-sm">
            W
          </div>
          <span className="font-bold text-sm tracking-tight text-neutral-900 dark:text-neutral-100 hidden sm:inline">
            Whiteboard Pro
          </span>
        </div>

        <div className="h-6 w-[1px] bg-neutral-200 dark:bg-neutral-800" />

        <div className="flex items-center gap-1.5">
          {isEditingName ? (
            <input
              type="text"
              value={tempName}
              onChange={(e) => setTempName(e.target.value)}
              onBlur={handleSaveName}
              onKeyDown={handleKeyDown}
              autoFocus
              className="text-xs font-semibold bg-neutral-100 dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded-lg px-2 py-1 focus:outline-none focus:ring-1.5 focus:ring-blue-500 w-36"
            />
          ) : (
            <span
              onClick={() => setIsEditingName(true)}
              className="text-xs font-semibold text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800/60 px-2 py-1 rounded-lg cursor-pointer transition whitespace-nowrap overflow-hidden text-ellipsis max-w-[150px]"
              title="Click to rename board"
            >
              {boardName}
            </span>
          )}
        </div>

        <div className="h-6 w-[1px] bg-neutral-200 dark:bg-neutral-800" />

        <button
          onClick={() => {
            if (window.confirm('Are you sure you want to clear the entire whiteboard? This cannot be undone.')) {
              onClear();
            }
          }}
          className="flex items-center gap-1 text-xs font-medium text-neutral-500 hover:text-rose-500 hover:bg-rose-500/10 px-2 py-1 rounded-lg transition cursor-pointer"
          title="Clear Board"
        >
          <Trash2 size={13} />
          <span className="hidden md:inline">Clear</span>
        </button>
      </div>

      {/* RIGHT SECTION (Undo/Redo, Import/Export, Theme, Help) */}
      <div className="flex items-center gap-2">
        {/* Undo/Redo */}
        <div className="flex items-center gap-0.5">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              canUndo
                ? 'text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
                : 'text-neutral-300 dark:text-neutral-700 cursor-not-allowed opacity-50'
            }`}
            title="Undo (Ctrl+Z)"
          >
            <Undo2 size={15} />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            className={`p-1.5 rounded-lg transition cursor-pointer ${
              canRedo
                ? 'text-neutral-700 hover:text-neutral-950 dark:text-neutral-300 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800'
                : 'text-neutral-300 dark:text-neutral-700 cursor-not-allowed opacity-50'
            }`}
            title="Redo (Ctrl+Y)"
          >
            <Redo2 size={15} />
          </button>
        </div>

        <div className="h-5 w-[1px] bg-neutral-200 dark:bg-neutral-800" />

        {/* File actions */}
        <input
          type="file"
          ref={fileInputRef}
          onChange={onImportJSON}
          accept=".json"
          className="hidden"
        />
        <button
          onClick={() => fileInputRef.current?.click()}
          className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          title="Import JSON (Ctrl+O)"
        >
          <Upload size={15} />
        </button>

        {/* Export Dropdown */}
        <div className="relative" ref={exportRef}>
          <button
            onClick={() => setIsExportOpen(!isExportOpen)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shadow-sm transition cursor-pointer"
          >
            <Download size={13} strokeWidth={2.5} />
            <span>Export</span>
            <ChevronDown size={12} strokeWidth={2.5} />
          </button>

          {isExportOpen && (
            <div className="absolute right-0 mt-1.5 w-48 bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-lg shadow-lg p-1.5 flex flex-col gap-0.5 z-50 animate-in fade-in slide-in-from-top-1">
              <button
                onClick={() => {
                  onExportJSON();
                  setIsExportOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md text-left cursor-pointer transition w-full"
              >
                <FileJson size={14} className="text-neutral-400 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold">Export JSON</span>
                  <span className="text-[9px] text-neutral-400">Save project backup</span>
                </div>
              </button>

              <div className="h-[1px] bg-neutral-100 dark:bg-neutral-800 my-1" />

              <button
                onClick={() => {
                  onExportImage('png');
                  setIsExportOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md text-left cursor-pointer transition w-full"
              >
                <FileImage size={14} className="text-neutral-400 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold">Export as PNG</span>
                  <span className="text-[9px] text-neutral-400">Transparent image</span>
                </div>
              </button>

              <button
                onClick={() => {
                  onExportImage('jpg');
                  setIsExportOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md text-left cursor-pointer transition w-full"
              >
                <FileImage size={14} className="text-neutral-400 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold">Export as JPG</span>
                  <span className="text-[9px] text-neutral-400">Solid white background</span>
                </div>
              </button>

              <button
                onClick={() => {
                  onExportImage('svg');
                  setIsExportOpen(false);
                }}
                className="flex items-center gap-2 px-2.5 py-1.5 text-xs font-medium text-neutral-700 dark:text-neutral-300 hover:bg-neutral-50 dark:hover:bg-neutral-800 rounded-md text-left cursor-pointer transition w-full"
              >
                <FileImage size={14} className="text-neutral-400 shrink-0" />
                <div className="flex flex-col">
                  <span className="font-semibold">Export as SVG</span>
                  <span className="text-[9px] text-neutral-400">Scalable Vector Graphic</span>
                </div>
              </button>
            </div>
          )}
        </div>

        <div className="h-5 w-[1px] bg-neutral-200 dark:bg-neutral-800" />

        {/* Theme toggle */}
        <button
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        >
          {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
        </button>

        {/* Help modal toggle */}
        <button
          onClick={onOpenHelp}
          className="p-1.5 rounded-lg text-neutral-600 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
          title="Help & Shortcuts (?)"
        >
          <HelpCircle size={15} />
        </button>
      </div>
    </header>
  );
}
