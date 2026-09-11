import type { AgentRun, ExecutionPlan, QualityGateResult } from '@epsilon/contracts';

interface Props {
  plan: ExecutionPlan | null;
  run: AgentRun | null;
  gate: QualityGateResult | null;
}

function Card({ title, status, statusColor, children, active }: { title: string; status: string; statusColor: string; children: string; active?: boolean }) {
  return (
    <div className={`p-4 rounded-2xl bg-app-card space-y-2 ${active ? 'border border-indigo-500/40' : 'border-subtle'}`}>
      <div className="text-xs text-white font-semibold">{title}</div>
      <div className={`text-[10px] font-mono ${statusColor}`}>{status}</div>
      <p className="text-xs text-app-muted">{children}</p>
    </div>
  );
}

export function SwarmView({ plan, run, gate }: Props) {
  const steps = plan?.steps.length ?? 0;
  const files = new Set(plan?.steps.flatMap((s) => s.filesToTouch) ?? []).size;
  return (
    <div className="app-view view-enter absolute inset-0 overflow-y-auto p-4 md:p-8">
      <div className="max-w-5xl w-full mx-auto space-y-6">
        <div className="border-subtle-b pb-4">
          <h2 className="text-lg font-bold text-white tracking-tight">Swarm DAG & Tareas Concurrentes</h2>
          <p className="text-xs text-app-muted mt-0.5">
            Partición por <code>filesToTouch</code> y ejecución de workers. {steps} pasos · {files} archivos únicos.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <Card title="1. Spec Formal" status={plan ? 'PASSED' : 'PENDIENTE'} statusColor="text-emerald-400">
            Arquitecto cognitivo en modo edit: deny.
          </Card>
          <Card title="2. Kahn DAG" status={plan ? 'RESOLVED (0 CICLOS)' : 'SIN PLAN'} statusColor="text-emerald-400">
            Ordenamiento topológico validado en el dominio.
          </Card>
          <Card
            title="3. Worker Swarm"
            status={run ? `${run.phase.toUpperCase()}` : 'STANDBY'}
            statusColor="text-indigo-400"
            active={Boolean(run && run.phase === 'running')}
          >
            {run ? `Agente ${run.agent} · ${run.modifiedFiles.length} archivos` : 'Un worker por defecto (MVP).'}
          </Card>
          <Card title="4. Hades Gate" status={gate ? `${gate.healthScore}%` : 'STANDBY'} statusColor="text-app-subtle">
            Compuerta de calidad (interna/Hades entrante).
          </Card>
        </div>

        {plan && (
          <div className="p-4 rounded-2xl bg-app-card border-subtle">
            <div className="text-xs font-semibold text-white mb-3">Grafo del plan (dependencias)</div>
            <div className="space-y-2 text-xs font-mono">
              {plan.steps.map((s, i) => (
                <div key={s.id} className="flex items-center space-x-2 text-app-muted">
                  <span className="text-app-subtle">{i + 1}.</span>
                  <span className="text-white">{s.title}</span>
                  {s.dependsOn.length > 0 && <span className="text-app-subtle">← {s.dependsOn.join(', ')}</span>}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
