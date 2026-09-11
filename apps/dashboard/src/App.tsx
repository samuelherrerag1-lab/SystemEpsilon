import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ChatMessage, ExecutionPlan, Project, QaReport, QualityGateResult, RoleBinding, StreamEvent } from '@epsilon/contracts';
import { api, buildStreamUrl, chatStream, type Meta } from './lib/api.js';
import { TopBar, type AppView, type PanelKey, type Stage } from './components/TopBar.js';
import { ArchitectChat } from './components/ArchitectChat.js';
import { PlanViewer } from './components/PlanViewer.js';
import { LiveExecution } from './components/LiveExecution.js';
import { StatusBar } from './components/StatusBar.js';
import { ModelsModal } from './components/ModelsModal.js';
import { GateModal } from './components/GateModal.js';
import { SpecModal } from './components/SpecModal.js';
import { CommandPalette, type CommandAction } from './components/CommandPalette.js';
import { QaInbox } from './components/QaInbox.js';
import { VaultView } from './components/VaultView.js';

type ModalKind = 'models' | 'gate' | 'cmd' | 'spec' | null;

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [projectPath, setProjectPath] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [phase, setPhase] = useState('DISCOVERY');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [specReady, setSpecReady] = useState(false);
  const [plan, setPlan] = useState<ExecutionPlan | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [runWorktree, setRunWorktree] = useState<string | null>(null);
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [gate, setGate] = useState<QualityGateResult | null>(null);
  const [qaReports, setQaReports] = useState<QaReport[]>([]);
  const [roles, setRoles] = useState<RoleBinding[]>([]);
  const [modelOptions, setModelOptions] = useState<string[]>([]);

  const [panels, setPanels] = useState<Record<PanelKey, boolean>>({ chat: true, plan: true, stream: true });
  const [view, setView] = useState<AppView>('conductor');
  const [modal, setModal] = useState<ModalKind>(null);

  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    api.meta().then(setMeta).catch(() => setMeta(null));
  }, []);

  const guard = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error inesperado');
    } finally {
      setBusy(false);
    }
  }, []);

  const subscribe = useCallback((id: string) => {
    esRef.current?.close();
    const es = new EventSource(buildStreamUrl(id));
    es.addEventListener('stream', (evt) => {
      const parsed = JSON.parse((evt as MessageEvent).data) as StreamEvent;
      setEvents((prev) => [...prev, parsed]);
      if (parsed.type === 'done') {
        es.close();
        api.getRun(id).then((r) => setRunWorktree(r.isolation.worktreePath ?? null)).catch(() => undefined);
      }
    });
    es.onerror = () => es.close();
    esRef.current = es;
  }, []);

  const loadRoles = useCallback(async () => {
    try {
      const [r, m] = await Promise.all([api.getRoles(), api.getModels().catch(() => ({ providers: [] }))]);
      setRoles(r);
      setModelOptions(m.providers.flatMap((p) => p.models.map((mm) => `${p.id}/${mm.modelId}`)));
    } catch {
      setRoles([]);
    }
  }, []);

  const loadQa = useCallback(async () => {
    if (!project) return;
    try {
      setQaReports(await api.listQa(project.id));
    } catch {
      /* QA opcional */
    }
  }, [project]);

  useEffect(() => {
    void loadRoles();
  }, [loadRoles]);
  useEffect(() => {
    void loadQa();
  }, [loadQa]);
  useEffect(() => () => esRef.current?.close(), []);

  const registerProject = () =>
    guard(async () => {
      const created = await api.createProject(projectPath.split(/[\\/]/).pop() ?? 'Proyecto', projectPath);
      setProject(created);
      const session = await api.createSession(created.id);
      setSessionId(session.id);
    });

  const send = (text: string) =>
    guard(async () => {
      if (!sessionId) return;
      setStreamingText('');
      await chatStream(sessionId, text, {
        onToken: (t) => setStreamingText((prev) => prev + t),
        onDone: (payload) => {
          setMessages((prev) => [...prev, payload.userMessage, payload.architectMessage]);
          setPhase(payload.phase);
          if (payload.architectMessage.specCandidate) setSpecReady(true);
          setStreamingText('');
        },
      });
    });

  const requestPlan = () =>
    guard(async () => {
      if (!sessionId) return;
      const spec = (await api.saveSpec(sessionId)) as { id: string };
      const { plan: generated } = await api.generatePlan(spec.id);
      setPlan(generated);
    });

  const approve = () =>
    guard(async () => {
      if (!plan) return;
      setPlan(await api.approvePlan(plan.id));
    });

  const implement = () =>
    guard(async () => {
      if (!plan) return;
      const { runId: newRunId } = await api.createBuild(plan.id);
      setEvents([]);
      setGate(null);
      setRunWorktree(null);
      setRunId(newRunId);
      subscribe(newRunId);
    });

  const verify = () =>
    guard(async () => {
      if (!runId) return;
      setGate(await api.verify(runId));
    });

  const autoheal = () =>
    guard(async () => {
      if (!runId) return;
      setGate(null);
      setEvents([]);
      subscribe(runId);
      await api.autoheal(runId);
    });

  const abort = () =>
    guard(async () => {
      if (!runId) return;
      await api.abortRun(runId);
    });

  const approveQa = (id: string) => guard(async () => { await api.approveQa(id); await loadQa(); });
  const rejectQa = (id: string) => guard(async () => { await api.rejectQa(id); await loadQa(); });
  const executeQa = (id: string) =>
    guard(async () => {
      const { runId: newRunId } = await api.executeQa(id);
      setGate(null);
      setEvents([]);
      setRunWorktree(null);
      setRunId(newRunId);
      subscribe(newRunId);
      await loadQa();
    });

  const bindRole = (role: string, modelId: string) =>
    guard(async () => {
      const [providerId] = modelId.includes('/') ? modelId.split('/') : ['opencode'];
      await api.setRole(role, { providerId: providerId ?? 'opencode', modelId: modelId.split('/').slice(1).join('/') });
      await loadRoles();
    });

  const stage: Stage = !project || !plan ? 'interview' : !plan.approvedByUser ? 'plan' : gate ? 'gate' : 'build';

  const modelLabel = useMemo(() => {
    const builder = roles.find((r) => r.role === 'builder') ?? roles.find((r) => r.role === 'architect');
    if (!builder?.modelId) return 'default OpenCode';
    return builder.modelId.length > 22 ? `${builder.modelId.slice(0, 20)}…` : builder.modelId;
  }, [roles]);

  const specMarkdown = useMemo(
    () => [...messages].reverse().find((m) => m.specCandidate)?.content ?? '',
    [messages],
  );

  const actions: CommandAction[] = [
    { label: 'Implementar Plan (Build en Worktree)', hint: 'Acción', run: () => void implement() },
    { label: 'Verificar Build (Compuerta interna)', hint: 'QA', run: () => void verify() },
    { label: 'Cambiar Modelo de IA en Caliente (Hot-Swap)', hint: 'Config', run: () => setModal('models') },
    { label: 'Ver Compuerta de Calidad', hint: 'QA', run: () => setModal('gate') },
    { label: 'Ver Especificación Técnica', hint: 'Spec', run: () => setModal('spec') },
  ];

  return (
    <div className="h-screen flex flex-col select-none bg-brand-black text-zinc-200 overflow-hidden">
      <TopBar
        project={project}
        projectPath={projectPath}
        onProjectPath={setProjectPath}
        onRegister={registerProject}
        stage={stage}
        modelLabel={modelLabel}
        gateScore={gate ? gate.healthScore : null}
        onOpenModal={(m) => setModal(m)}
        panels={panels}
        onTogglePanel={(p) => setPanels((prev) => ({ ...prev, [p]: !prev[p] }))}
        view={view}
        onView={setView}
      />

      {error && (
        <div className="mx-4 mt-2 rounded-lg px-3 py-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20">{error}</div>
      )}

      {!project ? (
        <div className="flex-1 grid place-items-center text-sm text-zinc-500">
          Registra un proyecto (arriba a la izquierda) para comenzar.
        </div>
      ) : (
        <main className="flex-1 relative overflow-hidden bg-brand-black">
          {view === 'vault' ? (
            <VaultView projectId={project.id} />
          ) : (
            <div className="flex h-full divide-x divide-zinc-800/60">
              {panels.chat && (
            <div className="panel-transition w-[30%] min-w-[280px] flex flex-col h-full shrink-0">
              <ArchitectChat
                messages={messages}
                streamingText={streamingText}
                phase={phase}
                canRequestPlan={specReady && !plan}
                busy={busy}
                onSend={send}
                onRequestPlan={requestPlan}
                onOpenSpec={() => setModal('spec')}
              />
            </div>
          )}

          {panels.plan && (
            <div className="panel-transition w-[35%] min-w-[300px] flex flex-col h-full shrink-0">
              <PlanViewer plan={plan} busy={busy} onApprove={approve} onImplement={implement} />
            </div>
          )}

          {panels.stream && (
            <div className="panel-transition flex-1 min-w-[300px] flex flex-col h-full overflow-hidden">
              <div className="flex-1 min-h-0">
                <LiveExecution events={events} runId={runId} worktree={runWorktree} busy={busy} onAbort={abort} />
              </div>
              <div className="p-2.5 hairline-t bg-brand-surface/40 flex flex-col gap-2">
                <button
                  onClick={gate && !gate.passed ? autoheal : verify}
                  disabled={busy || !runId}
                  className="w-full py-1.5 rounded text-xs font-medium bg-zinc-900 hover:bg-zinc-800 hairline text-zinc-200 disabled:opacity-50 transition"
                >
                  {gate && !gate.passed ? '🔁 Auto-corregir y re-verificar' : '🛡️ Verificar Build (Epsilon)'}
                </button>
                <div className="max-h-56 overflow-y-auto">
                  <QaInbox
                    reports={qaReports}
                    busy={busy}
                    onApprove={approveQa}
                    onReject={rejectQa}
                    onExecute={executeQa}
                    onRefresh={() => void loadQa()}
                  />
                </div>
              </div>
            </div>
          )}
            </div>
          )}
        </main>
      )}

      <StatusBar meta={meta} onOpenModels={() => setModal('models')} onOpenGate={() => setModal('gate')} />

      <ModelsModal
        open={modal === 'models'}
        onClose={() => setModal(null)}
        roles={roles}
        modelOptions={modelOptions}
        onBind={bindRole}
      />
      <GateModal open={modal === 'gate'} onClose={() => setModal(null)} gate={gate} />
      <SpecModal open={modal === 'spec'} onClose={() => setModal(null)} markdown={specMarkdown} />
      <CommandPalette open={modal === 'cmd'} onClose={() => setModal(null)} actions={actions} />
    </div>
  );
}
