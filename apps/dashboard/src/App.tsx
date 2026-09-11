import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  AgentRun,
  ChatMessage,
  ChatSession,
  ExecutionPlan,
  Project,
  QaReport,
  QualityGateResult,
  RoleBinding,
  StreamEvent,
} from '@epsilon/contracts';
import { api, buildStreamUrl, chatStream, type ChatTraceItem, type Meta } from './lib/api.js';
import type { AppView } from './lib/views.js';
import { Sidebar } from './components/Sidebar.js';
import { TopBar } from './components/TopBar.js';
import { ConductorView } from './components/ConductorView.js';
import { VaultView } from './components/VaultView.js';
import { SwarmView } from './components/SwarmView.js';
import { DiffStudioView } from './components/DiffStudioView.js';
import { HadesLabView } from './components/HadesLabView.js';
import { WorktreeDrawer } from './components/WorktreeDrawer.js';
import { ModelsModal } from './components/ModelsModal.js';
import { SpecModal } from './components/SpecModal.js';
import { CommandPalette, type CommandAction } from './components/CommandPalette.js';
import { ToolsModal } from './components/ToolsModal.js';

type ModalKind = 'models' | 'spec' | 'cmd' | 'tools' | null;

export default function App() {
  const [meta, setMeta] = useState<Meta | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [projectPath, setProjectPath] = useState('');
  const [project, setProject] = useState<Project | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [phase, setPhase] = useState('DISCOVERY');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [streamingText, setStreamingText] = useState('');
  const [liveTrace, setLiveTrace] = useState<ChatTraceItem[]>([]);
  const [pending, setPending] = useState(false);
  const [specReady, setSpecReady] = useState(false);
  const [plan, setPlan] = useState<ExecutionPlan | null>(null);
  const [runId, setRunId] = useState<string | null>(null);
  const [run, setRun] = useState<AgentRun | null>(null);
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [gate, setGate] = useState<QualityGateResult | null>(null);
  const [qaReports, setQaReports] = useState<QaReport[]>([]);
  const [roles, setRoles] = useState<RoleBinding[]>([]);
  const [modelOptions, setModelOptions] = useState<string[]>([]);

  const [view, setView] = useState<AppView>('conductor');
  const [modal, setModal] = useState<ModalKind>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [worktreeOpen, setWorktreeOpen] = useState(false);

  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    api.meta().then(setMeta).catch(() => setMeta(null));
  }, []);

  // Atajo Ctrl/Cmd+K
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setModal('cmd');
      }
      if (e.key === 'Escape') setModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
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
        api.getRun(id).then((r) => { setRun(r); setRunId(id); }).catch(() => undefined);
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

  const loadSessions = useCallback(async () => {
    if (!project) return;
    try {
      setSessions(await api.listSessions(project.id));
    } catch {
      setSessions([]);
    }
  }, [project]);

  const loadQa = useCallback(async () => {
    try {
      setQaReports(await api.listQa(project?.id));
    } catch {
      setQaReports([]);
    }
  }, [project]);

  useEffect(() => { void loadRoles(); }, [loadRoles]);
  useEffect(() => { void loadSessions(); }, [loadSessions]);
  useEffect(() => { void loadQa(); }, [loadQa]);
  useEffect(() => () => esRef.current?.close(), []);

  const registerProject = () =>
    guard(async () => {
      const created = await api.createProject(projectPath.split(/[\\/]/).pop() ?? 'Proyecto', projectPath);
      setProject(created);
      const session = await api.createSession(created.id);
      setSessionId(session.id);
      setSessions(await api.listSessions(created.id));
    });

  const newSession = () =>
    guard(async () => {
      if (!project) return;
      const session = await api.createSession(project.id);
      setSessionId(session.id);
      setMessages([]);
      setPlan(null);
      setSpecReady(false);
      setPhase('DISCOVERY');
      setSessions(await api.listSessions(project.id));
      setView('conductor');
    });

  const selectSession = (s: ChatSession) =>
    guard(async () => {
      setSessionId(s.id);
      setPhase(s.phase);
      setView('conductor');
      const detail = await api.getSession(s.id);
      setMessages(detail.messages);
      setSpecReady(detail.messages.some((m) => m.specCandidate));
    });

  const send = (text: string) =>
    guard(async () => {
      if (!sessionId) return;
      const optimistic: ChatMessage = {
        id: `local-${Date.now()}`,
        sessionId,
        role: 'user',
        content: text,
        phase: phase as ChatMessage['phase'],
        specCandidate: false,
        createdAt: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, optimistic]);
      setStreamingText('');
      setLiveTrace([]);
      setPending(true);
      try {
        await chatStream(sessionId, text, {
          onToken: (t) => setStreamingText((prev) => prev + t),
          onReasoning: (t) => setLiveTrace((prev) => [...prev, { type: 'reasoning', text: t }]),
          onTool: (tool) => setLiveTrace((prev) => [...prev, { type: 'tool', tool }]),
          onStep: (t) => setLiveTrace((prev) => [...prev, { type: 'step', text: t }]),
          onTraceError: (t) => setLiveTrace((prev) => [...prev, { type: 'error', text: t }]),
          onDone: (payload) => {
            setMessages((prev) => [...prev, payload.architectMessage]);
            setPhase(payload.phase);
            if (payload.architectMessage.specCandidate) setSpecReady(true);
            setStreamingText('');
            setLiveTrace([]);
            void loadSessions();
          },
        });
      } finally {
        setPending(false);
      }
    });

  const requestPlan = () =>
    guard(async () => {
      if (!sessionId) return;
      const spec = (await api.saveSpec(sessionId)) as { id: string };
      const { plan: generated } = await api.generatePlan(spec.id);
      setPlan(generated);
    });

  const approve = () => guard(async () => { if (plan) setPlan(await api.approvePlan(plan.id)); });

  const implement = () =>
    guard(async () => {
      if (!plan) return;
      const { runId: newRunId } = await api.createBuild(plan.id);
      setEvents([]);
      setGate(null);
      setRun(null);
      setRunId(newRunId);
      subscribe(newRunId);
    });

  const verify = () => guard(async () => { if (runId) setGate(await api.verify(runId)); });

  const autoheal = () =>
    guard(async () => {
      if (!runId) return;
      setGate(null);
      setEvents([]);
      subscribe(runId);
      await api.autoheal(runId);
    });

  const abort = () => guard(async () => { if (runId) await api.abortRun(runId); });

  const browserQa = (url: string) =>
    guard(async () => {
      if (!runId) return;
      setGate(await api.browserQa(runId, url));
    });

  const approveQa = (id: string) => guard(async () => { await api.approveQa(id); await loadQa(); });
  const rejectQa = (id: string) => guard(async () => { await api.rejectQa(id); await loadQa(); });
  const executeQa = (id: string) =>
    guard(async () => {
      const { runId: newRunId } = await api.executeQa(id);
      setGate(null);
      setEvents([]);
      setRun(null);
      setRunId(newRunId);
      subscribe(newRunId);
      await loadQa();
    });

  const bindRole = (role: string, modelId: string) =>
    guard(async () => {
      const parts = modelId.split('/');
      const providerId = parts.length > 1 ? parts[0]! : 'opencode';
      await api.setRole(role, { providerId, modelId: parts.slice(1).join('/') });
      await loadRoles();
    });

  const modelLabel = useMemo(() => {
    const builder = roles.find((r) => r.role === 'builder') ?? roles.find((r) => r.role === 'architect');
    return builder?.modelId ? (builder.modelId.length > 20 ? `${builder.modelId.slice(0, 18)}…` : builder.modelId) : 'default OpenCode';
  }, [roles]);

  const specMarkdown = useMemo(() => [...messages].reverse().find((m) => m.specCandidate)?.content ?? '', [messages]);
  const specTag = useMemo(
    () => (plan ? `#PLAN-${plan.id.slice(0, 4)}` : specReady ? '#SPEC' : '#SPEC-NUEVA'),
    [plan, specReady],
  );
  const sessionTitle = useMemo(() => {
    const spec = [...messages].reverse().find((m) => m.specCandidate);
    if (spec) return spec.content.replace(/[#*`>]/g, '').split('\n').map((l) => l.trim()).filter(Boolean)[1]?.slice(0, 40) ?? 'Especificación';
    return sessionId ? `Sesión ${sessionId.slice(0, 8)}` : 'Nueva Misión';
  }, [messages, sessionId]);

  const stage = !project || !plan ? 'descubrimiento' : !plan.approvedByUser ? 'plan' : gate ? 'verificación' : 'build';
  const worktree = run?.isolation.worktreePath ?? null;

  const actions: CommandAction[] = [
    { label: 'Ir a Conductor & Chat', hint: 'Vista', run: () => setView('conductor') },
    { label: 'Ir a Obsidian Graph Vault', hint: 'Vista', run: () => setView('vault') },
    { label: 'Ir a Swarm DAG & Tareas', hint: 'Vista', run: () => setView('swarm') },
    { label: 'Ir a Diff Studio', hint: 'Vista', run: () => setView('diffstudio') },
    { label: 'Ir a Hades QA Lab', hint: 'Vista', run: () => setView('hadeslab') },
    { label: 'Ejecutar Build en Worktree', hint: 'Acción', run: () => void implement() },
    { label: 'Verificar Build (Epsilon)', hint: 'QA', run: () => void verify() },
    { label: 'Cambiar Modelo (Hot-Swap)', hint: 'Config', run: () => setModal('models') },
    { label: 'Ver Especificación', hint: 'Spec', run: () => setModal('spec') },
  ];

  return (
    <div className="h-screen flex bg-app-bg text-app-text font-sans antialiased overflow-hidden select-none">
      <Sidebar
        view={view}
        onView={setView}
        project={project}
        sessions={sessions}
        activeSessionId={sessionId}
        onSelectSession={selectSession}
        onNewSession={newSession}
        modelLabel={modelLabel}
        onOpenModels={() => setModal('models')}
        onOpenCmd={() => setModal('cmd')}
        onOpenTools={() => setModal('tools')}
        hadesHealthy={Boolean(meta?.hades.healthy)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col h-full overflow-hidden relative">
        <h1 className="sr-only">SystemEpsilon — Consola de Dirección de Software</h1>
        <TopBar
          project={project}
          sessionTitle={sessionTitle}
          specTag={specTag}
          stage={stage}
          gateScore={gate ? gate.healthScore : null}
          onOpenVault={() => setView('vault')}
          onOpenHades={() => setView('hadeslab')}
          onOpenCmd={() => setModal('cmd')}
          onToggleWorktree={() => setWorktreeOpen((v) => !v)}
          onOpenMenu={() => setMobileOpen(true)}
        />

        {error && (
          <div className="mx-4 mt-2 rounded-xl px-3 py-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20">{error}</div>
        )}
        {meta && meta.persistence === 'memory' && (
          <div className="mx-4 mt-2 rounded-xl px-3 py-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/20">
            Modo volátil: Postgres no conectado. Los datos (proyectos, sesiones, runs) se pierden al reiniciar.
          </div>
        )}

        {!project ? (
          <div className="flex-1 grid place-items-center p-8">
            <div className="w-full max-w-md space-y-3 text-center">
              <p className="text-sm text-app-muted">Registra un proyecto para comenzar.</p>
              <div className="flex items-center space-x-2 bg-app-card border-subtle rounded-2xl px-4 py-3">
                <input
                  value={projectPath}
                  onChange={(e) => setProjectPath(e.target.value)}
                  placeholder="Ruta del proyecto (ej: C:\Users\...\mi-app)"
                  className="bg-transparent text-sm text-white placeholder-app-subtle flex-1 outline-none"
                />
                <button
                  onClick={registerProject}
                  disabled={busy || projectPath.trim().length === 0}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium disabled:opacity-50"
                >
                  Abrir
                </button>
              </div>
            </div>
          </div>
        ) : (
          <main className="flex-1 relative overflow-hidden" aria-label="Contenido principal">
            {view === 'conductor' && (
              <ConductorView
                messages={messages}
                streamingText={streamingText}
                liveTrace={liveTrace}
                pending={pending}
                plan={plan}
                phase={phase}
                specReady={specReady}
                busy={busy}
                onSend={send}
                onRequestPlan={requestPlan}
                onApprove={approve}
                onImplement={implement}
                onOpenSpec={() => setModal('spec')}
                onGoDiff={() => setView('diffstudio')}
              />
            )}
            {view === 'vault' && <VaultView projectId={project.id} />}
            {view === 'swarm' && <SwarmView plan={plan} run={run} gate={gate} />}
            {view === 'diffstudio' && <DiffStudioView run={run} events={events} worktree={worktree} />}
            {view === 'hadeslab' && (
              <HadesLabView
                gate={gate}
                qaReports={qaReports}
                busy={busy}
                canVerify={Boolean(runId) && run?.phase === 'completed'}
                hasRun={Boolean(runId)}
                onReaudit={gate && !gate.passed ? autoheal : verify}
                onApproveQa={approveQa}
                onRejectQa={rejectQa}
                onExecuteQa={executeQa}
                onBrowserQa={browserQa}
              />
            )}
          </main>
        )}
      </div>

      <WorktreeDrawer open={worktreeOpen} onClose={() => setWorktreeOpen(false)} run={run} worktree={worktree} />

      <ModelsModal open={modal === 'models'} onClose={() => setModal(null)} roles={roles} modelOptions={modelOptions} onBind={bindRole} />
      <SpecModal open={modal === 'spec'} onClose={() => setModal(null)} markdown={specMarkdown} />
      <ToolsModal open={modal === 'tools'} onClose={() => setModal(null)} />
      <CommandPalette open={modal === 'cmd'} onClose={() => setModal(null)} actions={actions} />
    </div>
  );
}
