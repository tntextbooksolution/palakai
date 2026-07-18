import { X } from 'lucide-react';

interface HelpModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function HelpModal({ isOpen, onClose }: HelpModalProps) {
  if (!isOpen) return null;

  const shortcuts = [
    { keys: ['V', 'S'], desc: 'Select Tool' },
    { keys: ['H'], desc: 'Highlighter' },
    { keys: ['P'], desc: 'Pen Tool' },
    { keys: ['K'], desc: 'Laser Pointer' },
    { keys: ['E'], desc: 'Eraser' },
    { keys: ['T'], desc: 'Text Tool' },
    { keys: ['N'], desc: 'Sticky Note' },
    { keys: ['R'], desc: 'Rectangle' },
    { keys: ['O'], desc: 'Circle' },
    { keys: ['L'], desc: 'Line' },
    { keys: ['A'], desc: 'Arrow' },
    { keys: ['Space + Drag'], desc: 'Pan Canvas' },
    { keys: ['Ctrl', 'Wheel'], desc: 'Zoom In / Out' },
    { keys: ['Ctrl', 'Z'], desc: 'Undo' },
    { keys: ['Ctrl', 'Y'], desc: 'Redo' },
    { keys: ['Delete', 'Backspace'], desc: 'Delete Selected' },
    { keys: ['Ctrl', 'S'], desc: 'Save Board JSON' },
    { keys: ['Ctrl', 'O'], desc: 'Open Board JSON' },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm transition-opacity"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800 rounded-2xl shadow-2xl p-6 text-neutral-800 dark:text-neutral-200 animate-in fade-in-50 zoom-in-95"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-between items-center pb-4 border-b border-neutral-100 dark:border-neutral-800">
          <h2 className="text-xl font-bold font-sans tracking-tight">Whiteboard Keyboard Shortcuts</h2>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-400 hover:text-neutral-600 dark:hover:text-neutral-100 hover:bg-neutral-100 dark:hover:bg-neutral-800 transition"
          >
            <X size={18} />
          </button>
        </div>

        <div className="mt-4 max-h-[350px] overflow-y-auto pr-2 grid grid-cols-1 md:grid-cols-2 gap-3">
          {shortcuts.map((sh, idx) => (
            <div
              key={idx}
              className="flex justify-between items-center p-2.5 bg-neutral-50 dark:bg-neutral-950/40 border border-neutral-100 dark:border-neutral-800/40 rounded-xl"
            >
              <span className="text-xs font-medium text-neutral-600 dark:text-neutral-400">{sh.desc}</span>
              <div className="flex gap-1">
                {sh.keys.map((k, kidx) => (
                  <kbd
                    key={kidx}
                    className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-white dark:bg-neutral-800 border border-neutral-300 dark:border-neutral-700 rounded shadow-[0_1px_1px_rgba(0,0,0,0.15)] text-neutral-700 dark:text-neutral-300"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="mt-6 flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium bg-neutral-900 dark:bg-neutral-100 hover:bg-neutral-800 dark:hover:bg-neutral-200 text-white dark:text-neutral-950 rounded-xl transition"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
