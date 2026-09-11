import { Search } from 'lucide-react';

export interface CommandAction {
  label: string;
  hint: string;
  run: () => void;
}

interface Props {
  open: boolean;
  onClose: () => void;
  actions: CommandAction[];
}

export function CommandPalette({ open, onClose, actions }: Props) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-24 p-4 bg-black/70 modal-backdrop" onClick={onClose}>
      <div className="w-full max-w-lg bg-brand-surface hairline rounded-xl shadow-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="p-3 hairline-b flex items-center space-x-2">
          <Search className="w-4 h-4 text-zinc-400" />
          <input
            autoFocus
            placeholder="Escribe un comando o busca una acción..."
            className="bg-transparent text-sm text-white placeholder-zinc-500 flex-1 outline-none"
          />
          <span className="text-[10px] font-mono text-zinc-500 px-1.5 py-0.5 bg-zinc-800 rounded">ESC</span>
        </div>
        <div className="p-2 space-y-1 text-xs max-h-64 overflow-y-auto">
          {actions.map((a) => (
            <button
              key={a.label}
              onClick={() => {
                a.run();
                onClose();
              }}
              className="w-full text-left px-2.5 py-2 rounded hover:bg-zinc-800/80 flex items-center justify-between text-zinc-200"
            >
              <span>{a.label}</span>
              <span className="text-[10px] font-mono text-zinc-500">{a.hint}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
