import { X, FileText } from 'lucide-react';

interface Props {
  open: boolean;
  onClose: () => void;
  markdown: string;
}

export function SpecModal({ open, onClose, markdown }: Props) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 modal-backdrop">
      <div className="w-full max-w-2xl bg-brand-surface hairline rounded-xl shadow-2xl p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-2.5">
          <div className="flex items-center space-x-2">
            <FileText className="w-4 h-4 text-violet-400" />
            <h2 className="text-sm font-semibold text-white">Especificación Técnica</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>
        <pre className="max-h-96 overflow-y-auto font-mono text-xs text-zinc-300 p-3 bg-black/70 rounded-lg hairline whitespace-pre-wrap">
          {markdown || '(sin especificación)'}
        </pre>
        <div className="pt-2 flex justify-end border-t border-zinc-800">
          <button onClick={onClose} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded text-xs transition">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
