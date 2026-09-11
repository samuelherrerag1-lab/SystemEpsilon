import { GitBranch, X } from 'lucide-react';
import type { AgentRun } from '@epsilon/contracts';

interface Props {
  open: boolean;
  onClose: () => void;
  run: AgentRun | null;
  worktree: string | null;
}

export function WorktreeDrawer({ open, onClose, run, worktree }: Props) {
  if (!open) return null;
  return (
    <div className="fixed inset-y-0 right-0 w-80 bg-app-surface border-subtle-l shadow-apple z-50 flex flex-col justify-between p-5">
      <div className="space-y-4">
        <div className="flex items-center justify-between border-subtle-b pb-3">
          <div className="flex items-center space-x-2 text-white font-semibold text-xs">
            <GitBranch className="w-4 h-4 text-emerald-400" />
            <span>Worktrees Activos en Disco</span>
          </div>
          <button onClick={onClose} className="p-1 rounded text-app-muted hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2 text-xs font-mono">
          {worktree ? (
            <div className="p-3 rounded-xl bg-app-card border-subtle space-y-1">
              <div className="text-emerald-400 font-bold break-all">{worktree}</div>
              {run && <div className="text-[10px] text-app-muted">run: {run.runId}</div>}
              {run && <div className="text-[10px] text-app-subtle">estado: {run.phase} · modificados: {run.modifiedFiles.length}</div>}
            </div>
          ) : (
            <p className="text-app-subtle">Sin worktree activo.</p>
          )}
        </div>
      </div>

      <div className="pt-3 border-subtle-t">
        <button
          onClick={onClose}
          className="w-full py-2 rounded-xl bg-app-surfaceHover hover:bg-app-card text-xs font-medium text-white transition"
        >
          Cerrar
        </button>
      </div>
    </div>
  );
}
