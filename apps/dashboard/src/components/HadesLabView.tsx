import { useState } from 'react';
import { ShieldCheck, RefreshCw, Check, X, Play, Globe } from 'lucide-react';
import type { QaReport, QualityGateResult } from '@epsilon/contracts';

interface Props {
  gate: QualityGateResult | null;
  qaReports: QaReport[];
  busy: boolean;
  canVerify: boolean;
  hasRun: boolean;
  onReaudit: () => void;
  onApproveQa: (id: string) => void;
  onRejectQa: (id: string) => void;
  onExecuteQa: (id: string) => void;
  onBrowserQa: (url: string) => void;
}

const DIMS: Array<{ key: keyof QualityGateResult['dimensions']; label: string; color: string }> = [
  { key: 'architecture', label: 'Arquitectura', color: 'text-indigo-400' },
  { key: 'visual', label: 'Visual / UX', color: 'text-purple-400' },
  { key: 'feedback', label: 'Feedback', color: 'text-cyan-400' },
  { key: 'accessibility', label: 'Accesibilidad', color: 'text-teal-400' },
];

export function HadesLabView({ gate, qaReports, busy, canVerify, hasRun, onReaudit, onApproveQa, onRejectQa, onExecuteQa, onBrowserQa }: Props) {
  const [url, setUrl] = useState('http://localhost:5174');
  return (
    <div className="app-view view-enter absolute inset-0 overflow-y-auto p-4 md:p-8">
      <div className="max-w-4xl w-full mx-auto space-y-6">
        <div className="border-subtle-b pb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-white tracking-tight">Hades QA — Laboratorio de Calidad</h2>
            <p className="text-xs text-app-muted mt-0.5">
              Verificación de Epsilon (interna) y QA entrante de Hades. Veredicto con evidencia.
            </p>
          </div>
          <button
            onClick={onReaudit}
            disabled={busy || !canVerify}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-apple transition flex items-center space-x-1.5 disabled:opacity-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Verificar / Re-Auditar</span>
          </button>
        </div>

        {!gate ? (
          <div className="p-6 rounded-2xl bg-app-card border-subtle text-center text-app-muted text-sm flex items-center justify-center space-x-2">
            <ShieldCheck className="w-4 h-4" />
            <span>Sin verificación todavía. Ejecuta un build y verifícalo.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-5 gap-4 text-center">
            <div className="p-4 rounded-2xl bg-app-card border-subtle space-y-1">
              <div className="text-xs text-app-muted">Health Total</div>
              <div className={`text-3xl font-bold font-mono my-1 ${gate.passed ? 'text-emerald-400' : 'text-rose-400'}`}>{gate.healthScore}%</div>
              <div className="text-[10px] text-app-subtle">Umbral: {gate.threshold}%</div>
            </div>
            {DIMS.map((d) => (
              <div key={d.key} className="p-4 rounded-2xl bg-app-card border-subtle space-y-1">
                <div className="text-xs text-app-muted">{d.label}</div>
                <div className={`text-2xl font-bold font-mono my-1 ${d.color}`}>{gate.dimensions[d.key]}%</div>
                <div className="text-[10px] text-app-subtle">{gate.hadesRunId}</div>
              </div>
            ))}
          </div>
        )}

        <div className="p-3 rounded-2xl bg-app-card border-subtle flex items-center gap-2">
          <Globe className="w-4 h-4 text-cyan-400 shrink-0" />
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="http://localhost:5174"
            className="bg-transparent text-xs text-white placeholder-app-subtle flex-1 outline-none font-mono"
          />
          <button
            onClick={() => onBrowserQa(url)}
            disabled={busy || !hasRun || url.trim().length === 0}
            className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition disabled:opacity-50"
          >
            Browser QA
          </button>
        </div>

        {gate && gate.findings.length > 0 && (
          <div className="space-y-2 text-xs">
            <div className="text-app-muted font-semibold">Observaciones:</div>
            {gate.findings.map((f) => (
              <div key={f.id} className="p-3 rounded-xl bg-app-card border-subtle flex items-center justify-between">
                <span className="text-zinc-200">{f.title}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-950/60 text-amber-300 rounded uppercase">{f.severity}</span>
              </div>
            ))}
          </div>
        )}

        <div className="space-y-2">
          <div className="text-xs font-semibold text-white">QA entrante ({qaReports.length})</div>
          {qaReports.length === 0 && <p className="text-xs text-app-subtle">Sin QA entrante de Hades.</p>}
          {qaReports.map((r) => (
            <div key={r.id} className="p-3 rounded-xl bg-app-card border-subtle space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-white">
                  {r.source} · {r.healthScore}/{r.threshold}
                </span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-app-surface text-app-muted">{r.status}</span>
              </div>
              {r.summary && <p className="text-[11px] text-app-muted">{r.summary}</p>}
              <div className="flex gap-1.5">
                {r.status === 'pending_review' && (
                  <>
                    <button onClick={() => onApproveQa(r.id)} disabled={busy} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-emerald-400/30 text-emerald-200 hover:bg-emerald-500/15 disabled:opacity-50">
                      <Check className="w-3 h-3" /> Aprobar
                    </button>
                    <button onClick={() => onRejectQa(r.id)} disabled={busy} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] border border-rose-400/30 text-rose-200 hover:bg-rose-500/15 disabled:opacity-50">
                      <X className="w-3 h-3" /> Rechazar
                    </button>
                  </>
                )}
                {r.status === 'approved' && (
                  <button onClick={() => onExecuteQa(r.id)} disabled={busy} className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-sky-500/15 border border-sky-400/30 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50">
                    <Play className="w-3 h-3" /> Ejecutar corrección
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
