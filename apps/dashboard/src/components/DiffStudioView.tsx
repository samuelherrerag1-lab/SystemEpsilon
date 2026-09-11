import { useMemo, useState } from 'react';
import type { AgentRun, StreamEvent } from '@epsilon/contracts';

interface Props {
  run: AgentRun | null;
  events: StreamEvent[];
  worktree: string | null;
}

export function DiffStudioView({ run, events, worktree }: Props) {
  const [selected, setSelected] = useState<string | null>(null);

  const files = useMemo(() => {
    const map = new Map<string, { added: number; removed: number }>();
    for (const f of run?.modifiedFiles ?? []) if (!map.has(f)) map.set(f, { added: 0, removed: 0 });
    for (const e of events) {
      if (e.type === 'file_edit' && e.file?.path) {
        map.set(e.file.path, { added: e.file.added ?? 0, removed: e.file.removed ?? 0 });
      }
    }
    return [...map.entries()].map(([path, stats]) => ({ path, ...stats }));
  }, [run, events]);

  const current = selected ?? files[0]?.path ?? null;
  const diff = current
    ? events.filter((e) => e.type === 'file_edit' && e.file?.path === current).map((e) => e.file?.diff).filter(Boolean).join('\n')
    : '';

  return (
    <div className="app-view view-enter absolute inset-0 flex flex-col md:flex-row overflow-hidden divide-y md:divide-y-0 md:divide-x divide-zinc-800/60">
      <div className="w-full md:w-72 bg-app-surface/50 border-subtle-r p-4 overflow-y-auto shrink-0 space-y-2">
        <div className="text-xs font-semibold text-white mb-2">Archivos Modificados</div>
        {files.length === 0 && <p className="text-app-subtle text-xs">Sin archivos modificados todavía.</p>}
        {files.map((f) => (
          <button
            key={f.path}
            onClick={() => setSelected(f.path)}
            className={`w-full text-left p-2.5 rounded-xl text-xs flex items-center justify-between transition ${
              current === f.path ? 'bg-app-card border-subtle text-white font-medium' : 'hover:bg-app-surfaceHover text-app-muted hover:text-white'
            }`}
          >
            <span className="truncate">{f.path}</span>
            {f.added > 0 && <span className="font-mono text-[10px] text-emerald-400">+{f.added}</span>}
          </button>
        ))}
      </div>

      <div className="flex-1 flex flex-col bg-app-bg overflow-hidden">
        <div className="h-11 px-4 flex items-center justify-between border-subtle-b bg-app-surface/30 text-xs">
          <span className="font-mono text-white truncate">{current ?? 'sin archivo'}</span>
          {worktree && <span className="text-app-subtle font-mono text-[10px] truncate">worktree: {worktree}</span>}
        </div>
        <div className="flex-1 p-4 overflow-y-auto font-mono text-xs space-y-1 text-zinc-300">
          {diff ? (
            <pre className="whitespace-pre-wrap">{diff}</pre>
          ) : (
            <p className="text-app-subtle">
              {current ? 'El proveedor no emitió el diff textual para este archivo.' : 'Ejecuta un build para ver los diffs.'}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
