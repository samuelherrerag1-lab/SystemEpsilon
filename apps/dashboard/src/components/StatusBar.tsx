import type { Meta } from '../lib/api.js';

interface Props {
  meta: Meta | null;
  onOpenModels: () => void;
  onOpenGate: () => void;
}

function Dot({ ok }: { ok: boolean }) {
  return <span className={`w-1.5 h-1.5 rounded-full ${ok ? 'bg-emerald-500' : 'bg-amber-500'}`} />;
}

export function StatusBar({ meta, onOpenModels, onOpenGate }: Props) {
  const postgres = meta?.persistence === 'postgres';
  return (
    <footer className="h-7 bg-brand-bg hairline-t flex items-center justify-between px-4 text-[11px] font-mono text-zinc-500 shrink-0">
      <div className="flex items-center space-x-3">
        <span className="flex items-center space-x-1">
          <Dot ok={Boolean(meta)} /> <span>{meta ? `OpenCode (${meta.transport})` : 'API offline'}</span>
        </span>
        <span>•</span>
        <span className="flex items-center space-x-1">
          <Dot ok={Boolean(meta?.hades.healthy)} /> <span>Hades QA (:8787)</span>
        </span>
        <span>•</span>
        <span className="flex items-center space-x-1">
          <Dot ok={postgres} /> <span>Postgres {postgres ? '(:5432)' : '(memoria)'}</span>
        </span>
      </div>
      <div className="flex items-center space-x-3">
        <span className="hover:text-zinc-300 cursor-pointer" onClick={onOpenModels}>Configurar Modelos</span>
        <span>•</span>
        <span className="hover:text-zinc-300 cursor-pointer" onClick={onOpenGate}>Ver Compuerta</span>
      </div>
    </footer>
  );
}
