import type { ReactNode } from 'react';
import { Brain, Wrench, FileText, Play, Square, AlertTriangle, ShieldQuestion } from 'lucide-react';
import type { StreamEvent } from '@epsilon/contracts';

interface Props {
  events: StreamEvent[];
  runId: string | null;
}

const ICONS: Record<StreamEvent['type'], ReactNode> = {
  reasoning: <Brain className="w-3 h-3 text-violet-300" />,
  text: <span className="text-slate-400">›</span>,
  tool: <Wrench className="w-3 h-3 text-sky-300" />,
  file_edit: <FileText className="w-3 h-3 text-amber-300" />,
  step_start: <Play className="w-3 h-3 text-emerald-300" />,
  step_finish: <Square className="w-3 h-3 text-slate-500" />,
  phase: <span className="text-[10px] text-slate-500">◈</span>,
  permission: <ShieldQuestion className="w-3 h-3 text-amber-300" />,
  error: <AlertTriangle className="w-3 h-3 text-rose-400" />,
  done: <span className="text-emerald-400">✓</span>,
};

function describe(e: StreamEvent): string {
  switch (e.type) {
    case 'tool':
      return `🔧 ${e.tool?.title ?? e.tool?.name ?? 'tool'}`;
    case 'file_edit':
      return `📝 ${e.file?.path ?? 'archivo'}`;
    case 'permission':
      return `permiso: ${e.permission?.title ?? e.permission?.permissionId ?? ''}`;
    case 'error':
      return e.text ?? 'error';
    case 'done':
      return 'completado';
    case 'phase':
      return e.text ?? 'fase';
    default:
      return e.text ?? '';
  }
}

export function LiveExecution({ events, runId }: Props) {
  return (
    <section className="flex flex-col h-full min-h-0 surface rounded-xl overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b hairline">
        <h2 className="text-sm font-semibold tracking-tight">3 · Live Execution</h2>
        <span className="text-[10px] font-mono text-slate-500">{runId ? runId.slice(0, 8) : 'sin run'}</span>
      </header>
      <div className="flex-1 overflow-y-auto scroll-thin px-4 py-3 space-y-1 min-h-0 font-mono text-[11px]">
        {events.length === 0 && <p className="text-slate-500">Sin actividad todavía.</p>}
        {events.map((e) => (
          <div key={`${e.seq}-${e.type}`} className="flex items-start gap-2">
            <span className="mt-0.5 shrink-0">{ICONS[e.type]}</span>
            <span className="text-slate-300 break-words whitespace-pre-wrap">{describe(e)}</span>
          </div>
        ))}
      </div>
    </section>
  );
}
