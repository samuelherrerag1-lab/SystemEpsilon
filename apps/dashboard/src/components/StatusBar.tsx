import type { Meta } from '../lib/api.js';

interface Props {
  meta: Meta | null;
  error: string | null;
}

export function StatusBar({ meta, error }: Props) {
  return (
    <footer className="flex items-center gap-4 px-4 py-2 text-[11px] text-slate-400 border-t hairline surface">
      <span className={meta ? 'text-emerald-400' : 'text-slate-500'}>
        ● {meta ? 'API conectada' : 'API sin conexión'}
      </span>
      {meta && (
        <>
          <span>OpenCode: {meta.transport}</span>
          <span className={meta.hades.healthy ? 'text-emerald-400' : 'text-amber-400'}>
            Hades: {meta.hades.healthy ? 'online' : 'offline'}
          </span>
          <span>Umbral: {meta.quality.threshold}</span>
          <span className="ml-auto">keyless ✓ · contratos v{meta.contractsVersion}</span>
        </>
      )}
      {error && <span className="ml-auto text-rose-400">{error}</span>}
    </footer>
  );
}
