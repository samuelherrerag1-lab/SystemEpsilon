import { useState } from 'react';
import { ListChecks, Play, Check, ChevronDown, Pencil } from 'lucide-react';
import type { ExecutionPlan } from '@epsilon/contracts';

interface Props {
  plan: ExecutionPlan | null;
  busy: boolean;
  onApprove: () => void;
  onImplement: () => void;
}

export function PlanViewer({ plan, busy, onApprove, onImplement }: Props) {
  const [openStep, setOpenStep] = useState<string | null>(null);
  const done = plan?.steps.filter((s) => s.done).length ?? 0;
  const total = plan?.steps.length ?? 0;

  return (
    <section className="panel-transition w-full flex flex-col bg-brand-bg h-full">
      <div className="h-9 px-3.5 flex items-center justify-between hairline-b bg-brand-surface/50 text-xs">
        <div className="flex items-center space-x-2 text-zinc-300 font-medium">
          <ListChecks className="w-3.5 h-3.5 text-indigo-400" />
          <span>Plan de Ejecución</span>
        </div>
        <span className="text-[11px] font-mono text-zinc-400">
          {total > 0 ? `${done} de ${total} pasos` : 'sin plan'}
        </span>
      </div>

      {plan && (
        <div className="p-3 hairline-b bg-brand-surface/30 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white truncate">{plan.summary}</div>
            <div className="text-[11px] text-zinc-400 mt-0.5">
              Plan: <span className={plan.approvedByUser ? 'text-emerald-400 font-mono' : 'text-amber-400 font-mono'}>
                {plan.approvedByUser ? 'Aprobado' : 'Pendiente'}
              </span>
              {plan.editedByUser && <span className="text-zinc-500"> · editado</span>}
            </div>
          </div>
          {!plan.approvedByUser ? (
            <button
              onClick={onApprove}
              disabled={busy}
              className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-md text-xs font-medium transition flex items-center space-x-1.5 disabled:opacity-50 shrink-0"
            >
              <Check className="w-3 h-3" />
              <span>Aprobar Plan</span>
            </button>
          ) : (
            <button
              onClick={onImplement}
              disabled={busy}
              className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded-md text-xs font-medium transition flex items-center space-x-1.5 disabled:opacity-50 shrink-0"
            >
              <Play className="w-3 h-3 fill-white" />
              <span>Ejecutar Build</span>
            </button>
          )}
        </div>
      )}

      <div className="flex-1 p-3.5 overflow-y-auto space-y-2 text-xs">
        {!plan && <p className="text-zinc-500">Aún no hay plan. Solicítalo desde el chat.</p>}
        {plan?.steps.map((step, i) => (
          <div key={step.id} className="rounded-lg bg-zinc-950 hairline p-3 hover:border-zinc-700/80 transition">
            <div className="flex items-center justify-between cursor-pointer" onClick={() => setOpenStep(openStep === step.id ? null : step.id)}>
              <div className="flex items-center space-x-2.5 min-w-0">
                <span className={`w-4 h-4 rounded border grid place-items-center text-[9px] ${step.done ? 'bg-emerald-600 border-emerald-500 text-white' : 'border-zinc-700 text-transparent'}`}>
                  ✓
                </span>
                <span className="font-medium text-zinc-200 truncate">
                  {i + 1}. {step.title}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-zinc-500 transition ${openStep === step.id ? 'rotate-180' : ''}`} />
            </div>
            {openStep === step.id && (
              <div className="mt-2 pt-2 border-t border-zinc-800/80 text-[11px] text-zinc-400 space-y-2">
                {step.description && <p className="leading-relaxed">{step.description}</p>}
                {step.filesToTouch.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {step.filesToTouch.map((f) => (
                      <span key={f} className="px-1.5 py-0.5 bg-zinc-900 text-zinc-400 font-mono text-[10px] rounded hairline">
                        {f}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="p-2.5 hairline-t bg-brand-surface/40 flex items-center justify-between text-[11px] text-zinc-500">
        <span>DAG: {plan ? 'sin dependencias circulares' : '—'}</span>
        <button className="hover:text-zinc-300 transition inline-flex items-center gap-1">
          <Pencil className="w-3 h-3" /> Editar Plan
        </button>
      </div>
    </section>
  );
}
