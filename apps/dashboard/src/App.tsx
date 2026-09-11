import { useCallback, useEffect, useRef, useState } from 'react';
import { FolderPlus, LoaderCircle } from 'lucide-react';
import type { ChatMessage, ExecutionPlan, Project, QaReport, QualityGateResult, StreamEvent } from '@epsilon/contracts';
import { api, buildStreamUrl, chatStream, type Meta } from './lib/api.js';
import { StatusBar } from './components/StatusBar.js';
import { ArchitectChat } from './components/ArchitectChat.js';
import { PlanViewer } from './components/PlanViewer.js';
import { LiveExecution } from './components/LiveExecution.js';
import { QualityGatePanel } from './components/QualityGatePanel.js';
import { QaInbox } from './components/QaInbox.js';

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
  const [events, setEvents] = useState<StreamEvent[]>([]);
  const [gate, setGate] = useState<QualityGateResult | null>(null);
  const [qaReports, setQaReports] = useState<QaReport[]>([]);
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
      setRunId(newRunId);
      subscribe(newRunId);
    });

  const subscribe = useCallback((id: string) => {
    esRef.current?.close();
    const es = new EventSource(buildStreamUrl(id));
    es.addEventListener('stream', (evt) => {
      const parsed = JSON.parse((evt as MessageEvent).data) as StreamEvent;
      setEvents((prev) => [...prev, parsed]);
      if (parsed.type === 'done') es.close();
    });
    es.onerror = () => es.close();
    esRef.current = es;
  }, []);

  useEffect(() => () => esRef.current?.close(), []);

  const loadQa = useCallback(async () => {
    if (!project) return;
    try {
      setQaReports(await api.listQa(project.id));
    } catch {
      // QA entrante es opcional; si falla, no bloquea
    }
  }, [project]);

  useEffect(() => {
    void loadQa();
  }, [loadQa]);

  const approveQa = (id: string) =>
    guard(async () => {
      await api.approveQa(id);
      await loadQa();
    });

  const rejectQa = (id: string) =>
    guard(async () => {
      await api.rejectQa(id);
      await loadQa();
    });

  const executeQa = (id: string) =>
    guard(async () => {
      const { runId: newRunId } = await api.executeQa(id);
      setGate(null);
      setEvents([]);
      setRunId(newRunId);
      subscribe(newRunId);
      await loadQa();
    });

  const certify = () =>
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

  return (
    <div className="flex flex-col h-full min-h-0">
      <header className="flex items-center gap-3 px-4 py-3 border-b hairline">
        <div className="w-8 h-8 rounded-lg bg-sky-500/15 border border-sky-400/30 grid place-items-center">
          <span className="text-sky-300 text-xs font-bold">ε</span>
        </div>
        <div className="min-w-0">
          <h1 className="text-base font-semibold tracking-tight">SystemEpsilon</h1>
          <p className="text-[11px] text-slate-400">Consola de Dirección de Software · keyless</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <input
            value={projectPath}
            onChange={(e) => setProjectPath(e.target.value)}
            placeholder="Ruta del proyecto…"
            className="w-72 bg-transparent border hairline rounded-lg px-3 py-1.5 text-xs outline-none focus:border-sky-400/40"
          />
          <button
            onClick={registerProject}
            disabled={busy || projectPath.trim().length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs surface-2 border hairline hover:border-sky-400/40 disabled:opacity-50"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Registrar
          </button>
          {busy && <LoaderCircle className="w-4 h-4 animate-spin text-slate-400" />}
        </div>
      </header>

      {error && (
        <div className="mx-4 mt-3 rounded-lg px-3 py-2 text-xs text-rose-300 bg-rose-500/10 border border-rose-500/20">
          {error}
        </div>
      )}

      {!project ? (
        <div className="flex-1 grid place-items-center text-sm text-slate-500 min-h-0">
          Registra un proyecto para comenzar.
        </div>
      ) : (
        <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-3 gap-3 p-3 overflow-hidden">
          <div className="min-h-0 flex flex-col gap-3">
            <div className="flex-1 min-h-0">
              <ArchitectChat
                messages={messages}
                streamingText={streamingText}
                phase={phase}
                canRequestPlan={specReady && !plan}
                busy={busy}
                onSend={send}
                onRequestPlan={requestPlan}
              />
            </div>
          </div>
          <div className="min-h-0 flex flex-col gap-3">
            <div className="flex-1 min-h-0">
              <PlanViewer plan={plan} busy={busy} onApprove={approve} onImplement={implement} />
            </div>
          </div>
          <div className="min-h-0 flex flex-col gap-3">
            <div className="flex-1 min-h-0">
              <LiveExecution events={events} runId={runId} />
            </div>
            <QualityGatePanel
              gate={gate}
              threshold={meta?.quality.threshold ?? 85}
              busy={busy}
              canCertify={Boolean(runId) && events.some((e) => e.type === 'done')}
              onCertify={certify}
              onAutoheal={autoheal}
            />
            <QaInbox
              reports={qaReports}
              busy={busy}
              onApprove={approveQa}
              onReject={rejectQa}
              onExecute={executeQa}
              onRefresh={() => void loadQa()}
            />
          </div>
        </main>
      )}

      <StatusBar meta={meta} error={null} />
    </div>
  );
}
