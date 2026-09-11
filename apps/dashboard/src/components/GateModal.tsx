import { X, ShieldCheck } from 'lucide-react';
import type { QualityGateResult } from '@epsilon/contracts';

interface Props {
  open: boolean;
  onClose: () => void;
  gate: QualityGateResult | null;
}

function scoreColor(v: number): string {
  if (v >= 85) return 'text-emerald-400';
  if (v >= 60) return 'text-amber-400';
  return 'text-rose-400';
}

export function GateModal({ open, onClose, gate }: Props) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 modal-backdrop">
      <div className="w-full max-w-2xl bg-brand-surface hairline rounded-xl shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div className="flex items-center space-x-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-semibold text-white">Compuerta de Calidad — Verificación</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!gate ? (
          <p className="text-xs text-zinc-400">Sin resultado de verificación todavía. Verifica un build o revisa el QA entrante.</p>
        ) : (
          <>
            <div className="grid grid-cols-4 gap-3 text-center">
              {[
                ['Total', gate.healthScore],
                ['Arquitectura', gate.dimensions.architecture],
                ['Visual/UX', gate.dimensions.visual],
                ['Accesibilidad', gate.dimensions.accessibility],
              ].map(([label, val]) => (
                <div key={label as string} className="p-3 rounded-lg bg-zinc-950 hairline">
                  <div className="text-[11px] text-zinc-400">{label as string}</div>
                  <div className={`text-2xl font-bold font-mono my-1 ${scoreColor(val as number)}`}>{val as number}%</div>
                </div>
              ))}
            </div>
            <div className="text-xs text-zinc-400">
              Umbral: <span className="font-mono text-zinc-300">{gate.threshold}%</span> · Fuente:{' '}
              <span className="font-mono text-zinc-300">{gate.hadesRunId}</span> · Estado:{' '}
              <span className={gate.passed ? 'text-emerald-400' : 'text-rose-400'}>{gate.passed ? 'Aprobado' : 'No aprobado'}</span>
            </div>
            {gate.findings.length > 0 && (
              <div className="space-y-2 text-xs max-h-56 overflow-y-auto">
                <div className="text-zinc-400 font-semibold">Observaciones:</div>
                {gate.findings.map((f) => (
                  <div key={f.id} className="p-2.5 rounded bg-zinc-950 hairline flex items-center justify-between">
                    <div className="space-y-0.5">
                      <div className="font-medium text-zinc-200">{f.title}</div>
                      {f.surface && <div className="text-[11px] text-zinc-500">{f.surface}</div>}
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 bg-amber-950/60 text-amber-300 rounded uppercase">
                      {f.severity}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        <div className="pt-2 flex justify-end border-t border-zinc-800">
          <button onClick={onClose} className="px-3 py-1.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded text-xs transition">
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
