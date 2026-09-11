import { ShieldCheck } from 'lucide-react';
import type { QualityGateResult } from '@epsilon/contracts';

interface Props {
  gate: QualityGateResult | null;
  threshold: number;
  busy: boolean;
  canCertify: boolean;
  onCertify: () => void;
  onAutoheal: () => void;
}

export function QualityGatePanel({ gate, threshold, busy, canCertify, onCertify, onAutoheal }: Props) {
  return (
    <section className="surface rounded-xl overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b hairline">
        <h2 className="text-sm font-semibold tracking-tight">🛡️ Quality Gate</h2>
        {gate && (
          <span className={`text-xs font-semibold ${gate.passed ? 'text-emerald-400' : 'text-rose-400'}`}>
            {gate.healthScore} / 100
          </span>
        )}
      </header>
      <div className="px-4 py-3 space-y-3">
        {!gate && (
          <>
            <p className="text-xs text-slate-400">Verifica el build con la compuerta interna de Epsilon (typecheck/test/build).</p>
            <button
              onClick={onCertify}
              disabled={busy || !canCertify}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-violet-500/15 border border-violet-400/30 text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
            >
              <ShieldCheck className="w-3.5 h-3.5" /> Verificar Build (Epsilon)
            </button>
          </>
        )}
        {gate && (
          <>
            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="surface-2 rounded-lg px-3 py-2">
                <div className="text-slate-500">Umbral</div>
                <div className="font-mono">{threshold}</div>
              </div>
              <div className="surface-2 rounded-lg px-3 py-2">
                <div className="text-slate-500">Resultado</div>
                <div className={gate.passed ? 'text-emerald-400' : 'text-rose-400'}>
                  {gate.passed ? 'Certificado' : 'No certificado'}
                </div>
              </div>
            </div>
            {gate.findings.length > 0 && (
              <ul className="text-[11px] text-rose-300/90 list-disc pl-4 space-y-0.5 max-h-40 overflow-y-auto scroll-thin">
                {gate.findings.map((f) => (
                  <li key={f.id}>
                    [{f.severity}] {f.title}
                  </li>
                ))}
              </ul>
            )}
            {!gate.passed && (
              <button
                onClick={onAutoheal}
                disabled={busy}
                className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-amber-500/15 border border-amber-400/30 text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
              >
                🔁 Auto-corregir y re-verificar
              </button>
            )}
          </>
        )}
      </div>
    </section>
  );
}
