import { useEffect, useState } from 'react';
import { X, Wifi, WifiOff, KeyRound, Puzzle } from 'lucide-react';
import { api } from '../lib/api.js';

interface ToolEntry {
  id: string;
  label: string;
  kind: string;
  keyless: boolean;
  purpose: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
}

export function ToolsModal({ open, onClose }: Props) {
  const [data, setData] = useState<{ mcpEnabled: boolean; connectivity: { npm: boolean }; catalog: ToolEntry[] } | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    setData(null);
    setError(false);
    api.getTools().then(setData).catch(() => setError(true));
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" onClick={onClose}>
      <div className="w-full max-w-xl bg-app-surface border-subtle rounded-3xl shadow-modal p-6 space-y-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-subtle-b pb-3">
          <div className="flex items-center space-x-2">
            <Puzzle className="w-4 h-4 text-indigo-400" />
            <h3 className="text-sm font-semibold text-white">Herramientas & MCP</h3>
          </div>
          <button onClick={onClose} className="p-1 text-app-muted hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        {error && <p className="text-xs text-rose-300">No se pudo cargar el catálogo de herramientas.</p>}

        {data && (
          <>
            <div className="flex items-center justify-between text-xs">
              <span className="text-app-muted">
                MCP inyectado a planner/builder:{' '}
                <span className={data.mcpEnabled ? 'text-emerald-400' : 'text-amber-400'}>{data.mcpEnabled ? 'activado' : 'desactivado'}</span>
              </span>
              <span className="flex items-center space-x-1 text-app-subtle">
                {data.connectivity.npm ? <Wifi className="w-3.5 h-3.5 text-emerald-400" /> : <WifiOff className="w-3.5 h-3.5 text-rose-400" />}
                <span>npm</span>
              </span>
            </div>

            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.catalog.map((t) => (
                <div key={t.id} className="p-3 rounded-2xl bg-app-card border-subtle flex items-center justify-between">
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white flex items-center space-x-2">
                      <span>{t.label}</span>
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-app-surface text-app-subtle">{t.kind}</span>
                    </div>
                    <div className="text-[11px] text-app-muted truncate">{t.purpose}</div>
                  </div>
                  {t.keyless ? (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-950/50 text-emerald-300 border border-emerald-800/30 shrink-0">
                      keyless
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-950/50 text-amber-300 border border-amber-800/30 shrink-0 flex items-center gap-1">
                      <KeyRound className="w-2.5 h-2.5" /> clave (OpenCode)
                    </span>
                  )}
                </div>
              ))}
            </div>

            <div className="pt-2 border-subtle-t text-[11px] text-app-subtle">
              Activa MCP con <code className="text-app-muted">OPENCODE_ENABLE_MCP=true</code>. Ver <code className="text-app-muted">docs/23</code>. Ley 1: Epsilon no guarda claves.
            </div>
          </>
        )}
      </div>
    </div>
  );
}
