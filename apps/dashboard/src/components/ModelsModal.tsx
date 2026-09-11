import { X } from 'lucide-react';
import type { RoleBinding } from '@epsilon/contracts';

interface Props {
  open: boolean;
  onClose: () => void;
  roles: RoleBinding[];
  modelOptions: string[];
  onBind: (role: string, modelId: string) => void;
}

const ROLE_LABEL: Record<string, string> = {
  architect: 'Architect (Entrevista y Spec)',
  planner: 'Planner (Estrategia y DAG)',
  builder: 'Builder (Mutación en Worktree)',
  verifier: 'Verificador',
  documenter: 'Documentador',
};

export function ModelsModal({ open, onClose, roles, modelOptions, onBind }: Props) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 modal-backdrop">
      <div className="w-full max-w-xl bg-brand-surface hairline rounded-xl shadow-2xl p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
          <div>
            <h2 className="text-sm font-semibold text-white">Registro de Modelos & Hot-Swap</h2>
            <p className="text-xs text-zinc-400 mt-0.5">Sin claves en Epsilon. Aplica de inmediato en el siguiente turno.</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-3 text-xs">
          {roles.map((r) => (
            <div key={r.role} className="flex items-center justify-between p-2.5 rounded-lg bg-zinc-950 hairline">
              <div>
                <div className="font-medium text-white">{ROLE_LABEL[r.role] ?? r.role}</div>
                <div className="text-[11px] text-zinc-500">Agente: {r.agent ?? `epsilon-${r.role}`}</div>
              </div>
              <select
                value={r.modelId}
                onChange={(e) => onBind(r.role, e.target.value)}
                className="bg-zinc-900 hairline rounded px-2 py-1 text-zinc-200 outline-none max-w-[240px]"
              >
                <option value="">— default de OpenCode —</option>
                {modelOptions.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          ))}
          {roles.length === 0 && <p className="text-zinc-500">No hay roles cargados (¿OpenCode disponible?).</p>}
        </div>

        <div className="pt-2 flex items-center justify-between border-t border-zinc-800 text-xs">
          <span className="text-zinc-500 text-[11px]">Ley 1: no se guardan ni piden credenciales.</span>
          <button
            onClick={onClose}
            className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white rounded font-medium transition"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
