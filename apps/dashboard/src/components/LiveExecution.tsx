import { useMemo, useState } from 'react';
import { Terminal, Brain, FileCode, CheckCircle, AlertTriangle, ChevronDown } from 'lucide-react';
import type { StreamEvent } from '@epsilon/contracts';

interface Props {
  events: StreamEvent[];
  runId: string | null;
  worktree: string | null;
  busy: boolean;
  onAbort: () => void;
}

type Filter = 'all' | 'tools' | 'diffs';

export function LiveExecution({ events, runId, worktree, busy, onAbort }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const [reasoningOpen, setReasoningOpen] = useState(false);

  const reasoning = useMemo(() => events.filter((e) => e.type === 'reasoning'), [events]);
  const tools = useMemo(() => events.filter((e) => e.type === 'tool'), [events]);
  const diffs = useMemo(() => events.filter((e) => e.type === 'file_edit'), [events]);
  const phases = useMemo(
    () => events.filter((e) => e.type === 'phase' || e.type === 'error' || e.type === 'done' || e.type === 'step_start' || e.type === 'step_finish'),
    [events],
  );

  return (
    <section className="panel-transition w-full flex flex-col bg-brand-bg h-full overflow-hidden">
      <div className="h-9 px-3.5 flex items-center justify-between hairline-b bg-brand-surface/50 text-xs">
        <div className="flex items-center space-x-3">
          <div className="flex items-center space-x-2 text-zinc-300 font-medium">
            <Terminal className="w-3.5 h-3.5 text-emerald-400" />
            <span>Ejecución en Vivo & Diffs</span>
          </div>
          <div className="flex items-center space-x-1 font-mono text-[10px]">
            <button onClick={() => setFilter('all')} className={`px-2 py-0.5 rounded ${filter === 'all' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}>Todos</button>
            <button onClick={() => setFilter('tools')} className={`px-2 py-0.5 rounded ${filter === 'tools' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}>Tools</button>
            <button onClick={() => setFilter('diffs')} className={`px-2 py-0.5 rounded ${filter === 'diffs' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-white'}`}>Diffs</button>
          </div>
        </div>
        <span className="text-[11px] font-mono text-zinc-400">run: {runId ? `#${runId.slice(0, 8)}` : '—'}</span>
      </div>

      <div className="flex-1 p-3.5 overflow-y-auto space-y-2.5 font-mono text-xs">
        {events.length === 0 && <p className="text-zinc-500 font-sans">Sin actividad todavía.</p>}

        {reasoning.length > 0 && filter === 'all' && (
          <div className="rounded-lg bg-zinc-950 hairline border-violet-900/30 overflow-hidden">
            <div className="px-3 py-2 flex items-center justify-between cursor-pointer hover:bg-zinc-900/50 transition" onClick={() => setReasoningOpen(!reasoningOpen)}>
              <span className="flex items-center space-x-2 text-violet-300 font-sans font-medium text-[11px]">
                <Brain className="w-3.5 h-3.5 text-violet-400" />
                <span>Razonamiento del Builder ({reasoning.length})</span>
              </span>
              <ChevronDown className={`w-3.5 h-3.5 text-zinc-500 transition ${reasoningOpen ? 'rotate-180' : ''}`} />
            </div>
            {reasoningOpen && (
              <div className="p-3 bg-black/60 border-t border-zinc-900 text-zinc-400 text-[11px] font-sans leading-relaxed whitespace-pre-wrap">
                {reasoning.map((e) => e.text).filter(Boolean).join('\n')}
              </div>
            )}
          </div>
        )}

        {(filter === 'all' || filter === 'tools') &&
          tools.map((e) => (
            <div key={e.seq} className="p-2.5 rounded-lg bg-zinc-950 hairline text-zinc-300 flex items-center justify-between">
              <div className="flex items-center space-x-2 min-w-0">
                <CheckCircle className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-zinc-400 truncate">{e.tool?.title ?? e.tool?.name ?? 'tool'}</span>
              </div>
              {e.tool?.status && <span className="text-[10px] font-mono text-zinc-500">{e.tool.status}</span>}
            </div>
          ))}

        {(filter === 'all' || filter === 'diffs') &&
          diffs.map((e) => (
            <div key={e.seq} className="rounded-lg bg-zinc-950 hairline overflow-hidden">
              <div className="px-3 py-2 flex items-center justify-between bg-zinc-900/40 hairline-b">
                <div className="flex items-center space-x-2 text-[11px] min-w-0">
                  <FileCode className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="text-zinc-200 font-medium truncate">{e.file?.path ?? 'archivo'}</span>
                </div>
                {e.file?.added !== undefined && <span className="text-emerald-400 font-mono text-[10px]">+{e.file.added}</span>}
              </div>
              {e.file?.diff && (
                <pre className="p-2.5 bg-black/80 text-[10px] overflow-x-auto text-zinc-400 whitespace-pre-wrap">{e.file.diff}</pre>
              )}
            </div>
          ))}

        {filter === 'all' &&
          phases.map((e) => (
            <div
              key={e.seq}
              className={`flex items-center space-x-2 text-[11px] font-sans ${
                e.type === 'error' ? 'text-rose-400' : e.type === 'done' ? 'text-emerald-400' : 'text-zinc-500'
              }`}
            >
              {e.type === 'error' ? <AlertTriangle className="w-3 h-3" /> : <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />}
              <span>{e.text ?? e.type}</span>
            </div>
          ))}
      </div>

      <div className="p-2.5 hairline-t bg-brand-surface/40 flex items-center justify-between text-xs">
        <span className="text-zinc-500 font-mono text-[11px] truncate">{worktree ? `worktree: ${worktree}` : 'sin worktree'}</span>
        <button
          onClick={onAbort}
          disabled={busy || !runId}
          className="px-2.5 py-1 rounded bg-rose-950/30 hover:bg-rose-900/40 text-rose-300 hairline border-rose-800/30 text-[11px] transition disabled:opacity-50"
        >
          Abortar y Revertir
        </button>
      </div>
    </section>
  );
}
