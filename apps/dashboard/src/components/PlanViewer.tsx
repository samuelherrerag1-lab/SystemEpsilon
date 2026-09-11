import { Check, Rocket } from 'lucide-react';
import type { ExecutionPlan } from '@epsilon/contracts';

interface Props {
  plan: ExecutionPlan | null;
  busy: boolean;
  onApprove: () => void;
  onImplement: () => void;
}

export function PlanViewer({ plan, busy, onApprove, onImplement }: Props) {
  return (
    <section className="flex flex-col h-full min-h-0 surface rounded-xl overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b hairline">
        <h2 className="text-sm font-semibold tracking-tight">2 · Interactive Plan</h2>
        {plan && (
          <span className={`text-[10px] uppercase tracking-widest ${plan.approvedByUser ? 'text-emerald-400' : 'text-amber-400'}`}>
            {plan.approvedByUser ? 'aprobado' : 'pendiente'}
          </span>
        )}
      </header>

      <div className="flex-1 overflow-y-auto scroll-thin px-4 py-3 space-y-3 min-h-0">
        {!plan && <p className="text-xs text-slate-500">Aún no hay plan. Solicítalo desde el chat.</p>}
        {plan && (
          <>
            <p className="text-xs text-slate-300">{plan.summary}</p>
            {plan.risks.length > 0 && (
              <ul className="text-[11px] text-amber-300/90 list-disc pl-4 space-y-0.5">
                {plan.risks.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            <ol className="space-y-2">
              {plan.steps.map((step, i) => (
                <li key={step.id} className="surface-2 rounded-lg px-3 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-slate-500">{i + 1}</span>
                    <span className="text-xs font-medium">{step.title}</span>
                  </div>
                  {step.description && <p className="mt-1 text-[11px] text-slate-400">{step.description}</p>}
                  {step.filesToTouch.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {step.filesToTouch.map((f) => (
                        <code key={f} className="text-[10px] px-1.5 py-0.5 rounded bg-black/40 border hairline font-mono">
                          {f}
                        </code>
                      ))}
                    </div>
                  )}
                </li>
              ))}
            </ol>
          </>
        )}
      </div>

      {plan && (
        <div className="flex gap-2 px-4 py-3 border-t hairline">
          {!plan.approvedByUser && (
            <button
              onClick={onApprove}
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium surface-2 border hairline hover:border-emerald-400/40 disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" /> Aprobar plan
            </button>
          )}
          {plan.approvedByUser && (
            <button
              onClick={onImplement}
              disabled={busy}
              className="flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50"
            >
              <Rocket className="w-3.5 h-3.5" /> Implementar Plan (Modo Build)
            </button>
          )}
        </div>
      )}
    </section>
  );
}
