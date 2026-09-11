import { Check, X, Play, RefreshCw, Inbox } from 'lucide-react';
import type { QaReport } from '@epsilon/contracts';

interface Props {
  reports: QaReport[];
  busy: boolean;
  onApprove: (id: string) => void;
  onReject: (id: string) => void;
  onExecute: (id: string) => void;
  onRefresh: () => void;
}

const STATUS_STYLE: Record<QaReport['status'], string> = {
  pending_review: 'text-amber-300 border-amber-400/30 bg-amber-500/10',
  approved: 'text-sky-300 border-sky-400/30 bg-sky-500/10',
  rejected: 'text-rose-300 border-rose-400/30 bg-rose-500/10',
  executed: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10',
};

export function QaInbox({ reports, busy, onApprove, onReject, onExecute, onRefresh }: Props) {
  return (
    <section className="surface rounded-xl overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b hairline">
        <h2 className="text-sm font-semibold tracking-tight inline-flex items-center gap-2">
          <Inbox className="w-4 h-4 text-slate-400" /> QA entrante
        </h2>
        <button
          onClick={onRefresh}
          disabled={busy}
          className="p-1.5 rounded-lg surface-2 border hairline hover:border-sky-400/40 disabled:opacity-50"
          aria-label="Refrescar QA"
        >
          <RefreshCw className="w-3 h-3" />
        </button>
      </header>

      <div className="px-4 py-3 space-y-2 max-h-72 overflow-y-auto scroll-thin">
        {reports.length === 0 && (
          <p className="text-xs text-slate-500">
            Sin QA entrante. Hades (u otra fuente) puede enviarlo a <code>/api/qa/intake</code>.
          </p>
        )}
        {reports.map((r) => (
          <div key={r.id} className="surface-2 rounded-lg px-3 py-2 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium">
                {r.source} · {r.healthScore}/{r.threshold}
              </span>
              <span className={`text-[10px] px-1.5 py-0.5 rounded border ${STATUS_STYLE[r.status]}`}>{r.status}</span>
            </div>
            {r.summary && <p className="text-[11px] text-slate-400">{r.summary}</p>}
            {r.findings.length > 0 && (
              <ul className="text-[10px] text-slate-400 list-disc pl-4 space-y-0.5">
                {r.findings.slice(0, 3).map((f) => (
                  <li key={f.id}>
                    [{f.severity}] {f.title}
                  </li>
                ))}
                {r.findings.length > 3 && <li>+{r.findings.length - 3} más…</li>}
              </ul>
            )}
            <div className="flex gap-1.5 pt-0.5">
              {r.status === 'pending_review' && (
                <>
                  <button
                    onClick={() => onApprove(r.id)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-50"
                  >
                    <Check className="w-3 h-3" /> Aprobar
                  </button>
                  <button
                    onClick={() => onReject(r.id)}
                    disabled={busy}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-rose-400/30 text-rose-200 hover:bg-rose-500/15 disabled:opacity-50"
                  >
                    <X className="w-3 h-3" /> Rechazar
                  </button>
                </>
              )}
              {r.status === 'approved' && (
                <button
                  onClick={() => onExecute(r.id)}
                  disabled={busy}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-sky-500/15 border border-sky-400/30 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                >
                  <Play className="w-3 h-3" /> Ejecutar corrección
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
