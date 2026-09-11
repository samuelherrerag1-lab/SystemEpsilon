import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import {
  ShieldCheck,
  Check,
  Loader2,
  Play,
  ClipboardList,
  Maximize2,
  ArrowUp,
  Lock,
  Brain,
  Wrench,
  AlertTriangle,
  Circle,
} from 'lucide-react';
import type { ChatMessage, ExecutionPlan } from '@epsilon/contracts';
import type { ChatTraceItem } from '../lib/api.js';

interface Props {
  messages: ChatMessage[];
  streamingText: string;
  liveTrace: ChatTraceItem[];
  pending: boolean;
  plan: ExecutionPlan | null;
  phase: string;
  specReady: boolean;
  busy: boolean;
  onSend: (t: string) => void;
  onRequestPlan: () => void;
  onApprove: () => void;
  onImplement: () => void;
  onOpenSpec: () => void;
  onGoDiff: () => void;
}

function TraceLine({ item }: { item: ChatTraceItem }) {
  if (item.type === 'reasoning') {
    return (
      <div className="flex items-start space-x-2 text-[11px] text-violet-300/90">
        <Brain className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span className="whitespace-pre-wrap">{item.text}</span>
      </div>
    );
  }
  if (item.type === 'tool') {
    return (
      <div className="flex items-center space-x-2 text-[11px] text-sky-300">
        <Wrench className="w-3.5 h-3.5 shrink-0" />
        <span className="text-app-muted">{item.tool?.name ?? 'tool'}</span>
        <span className="truncate">{item.tool?.title ?? ''}</span>
        {item.tool?.status && <span className="text-app-subtle font-mono">{item.tool.status}</span>}
      </div>
    );
  }
  if (item.type === 'error') {
    return (
      <div className="flex items-start space-x-2 text-[11px] text-rose-300">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span className="whitespace-pre-wrap">{item.text}</span>
      </div>
    );
  }
  return (
    <div className="flex items-center space-x-2 text-[11px] text-app-subtle">
      <Circle className="w-2.5 h-2.5 shrink-0" />
      <span>{item.text === 'step_start' ? 'paso iniciado' : 'paso completado'}</span>
    </div>
  );
}

export function ConductorView({
  messages,
  streamingText,
  liveTrace,
  pending,
  plan,
  phase,
  specReady,
  busy,
  onSend,
  onRequestPlan,
  onApprove,
  onImplement,
  onOpenSpec,
  onGoDiff,
}: Props) {
  const [text, setText] = useState('');
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, streamingText, liveTrace, pending]);

  const submit = () => {
    const v = text.trim();
    if (!v || busy) return;
    onSend(v);
    setText('');
  };

  const live = pending || streamingText.length > 0 || liveTrace.length > 0;

  return (
    <div className="app-view view-enter absolute inset-0 flex flex-col">
      <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 md:p-8">
        <div className="max-w-3xl w-full mx-auto space-y-6">
          {messages.length === 0 && !live && (
            <p className="text-sm text-app-muted">Describe el requerimiento en lenguaje natural para iniciar la entrevista.</p>
          )}

          {messages.map((m) =>
            m.role === 'user' ? (
              <div key={m.id} className="msg-enter flex items-start space-x-4">
                <div className="w-8 h-8 rounded-full bg-app-card border-subtle flex items-center justify-center font-semibold text-xs text-white shrink-0 mt-0.5">
                  S
                </div>
                <div className="space-y-1 flex-1">
                  <div className="text-xs font-semibold text-app-muted">Sam (Usuario)</div>
                  <div className="text-sm text-app-text leading-relaxed whitespace-pre-wrap">{m.content}</div>
                </div>
              </div>
            ) : (
              <div key={m.id} className="msg-enter flex items-start space-x-4">
                <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center font-mono font-bold text-xs text-white shrink-0 mt-0.5 shadow-md">
                  ε
                </div>
                <div className="space-y-3 flex-1 min-w-0">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-white">SystemEpsilon Staff Architect</div>
                    <span className="text-[11px] font-mono text-emerald-400 flex items-center space-x-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{m.phase}</span>
                    </span>
                  </div>
                  <div className="text-sm text-app-muted leading-relaxed prose prose-invert prose-sm max-w-none [&_pre]:overflow-x-auto">
                    <ReactMarkdown>{m.content}</ReactMarkdown>
                  </div>
                  {m.specCandidate && (
                    <button
                      onClick={onOpenSpec}
                      className="px-3 py-1.5 rounded-xl bg-app-card hover:bg-app-surfaceHover border-subtle text-white text-xs font-medium transition flex items-center space-x-1.5"
                    >
                      <Maximize2 className="w-3.5 h-3.5" />
                      <span>Ver Especificación Completa</span>
                    </button>
                  )}
                </div>
              </div>
            ),
          )}

          {/* Burbuja en vivo del Arquitecto: trace de tools/razonamiento + texto typed */}
          {live && (
            <div className="msg-enter flex items-start space-x-4">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center font-mono font-bold text-xs text-white shrink-0 mt-0.5 shadow-md">
                ε
              </div>
              <div className="space-y-3 flex-1 min-w-0">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-semibold text-white flex items-center space-x-2">
                    <span>SystemEpsilon Staff Architect</span>
                    {pending && streamingText.length === 0 && <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />}
                  </div>
                  <span className="text-[11px] font-mono text-indigo-300">{phase}</span>
                </div>

                {liveTrace.length > 0 && (
                  <div className="trace-scroll rounded-xl bg-black/40 border-subtle p-3 space-y-1.5">
                    {liveTrace.map((item, i) => (
                      <TraceLine key={i} item={item} />
                    ))}
                  </div>
                )}

                {streamingText.length > 0 ? (
                  <div className="text-sm text-app-muted leading-relaxed prose prose-invert prose-sm max-w-none caret">
                    <ReactMarkdown>{streamingText}</ReactMarkdown>
                  </div>
                ) : (
                  pending && (
                    <div className="flex items-center space-x-1.5 text-app-subtle text-sm">
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce" />
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:120ms]" />
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-bounce [animation-delay:240ms]" />
                      <span className="ml-2 text-xs">Pensando…</span>
                    </div>
                  )
                )}
              </div>
            </div>
          )}

          {specReady && !plan && !live && (
            <button
              onClick={onRequestPlan}
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition flex items-center justify-center space-x-2 disabled:opacity-50"
            >
              <ClipboardList className="w-4 h-4" />
              <span>Solicitar Plan a OpenCode</span>
            </button>
          )}

          {plan && (
            <div className="msg-enter rounded-2xl bg-app-card border-subtle p-5 md:p-6 space-y-4 shadow-apple-card">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between border-subtle-b pb-4 gap-2">
                <div>
                  <div className="flex items-center space-x-2">
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                    <h3 className="text-base font-semibold text-white tracking-tight">Plan de Ejecución</h3>
                  </div>
                  <p className="text-xs text-app-muted mt-0.5">{plan.summary.slice(0, 140)}</p>
                </div>
                <span
                  className={`self-start sm:self-auto px-2.5 py-1 rounded-full font-mono text-xs border ${
                    plan.approvedByUser
                      ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                  }`}
                >
                  {plan.approvedByUser ? 'Aprobado' : 'Pendiente'}
                </span>
              </div>

              <div className="space-y-2.5 text-xs">
                {plan.steps.map((step, i) => (
                  <div
                    key={step.id}
                    className={`p-3 rounded-xl border-subtle flex items-center justify-between ${
                      step.done ? 'bg-app-surface/60' : i === 0 && plan.approvedByUser ? 'bg-indigo-950/20 border-indigo-500/40' : 'bg-app-surface/40'
                    }`}
                  >
                    <div className="flex items-center space-x-3 min-w-0">
                      {step.done ? (
                        <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : i === 0 && plan.approvedByUser ? (
                        <Loader2 className="w-4 h-4 text-indigo-400 animate-spin shrink-0" />
                      ) : (
                        <span className="w-4 h-4 rounded-full bg-zinc-800 text-app-subtle flex items-center justify-center font-mono text-[10px] shrink-0">
                          {i + 1}
                        </span>
                      )}
                      <span className="text-white font-medium truncate">{step.title}</span>
                    </div>
                    <span className="font-mono text-app-subtle text-[11px] shrink-0">
                      {step.done ? 'DONE' : i === 0 && plan.approvedByUser ? 'EN PROGRESO' : 'WAITING'}
                    </span>
                  </div>
                ))}
              </div>

              <div className="pt-3 border-subtle-t flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center space-x-2 text-xs text-app-muted">
                  <Lock className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Árbol raíz protegido (worktree + snapshot)</span>
                </div>
                <div className="flex items-center space-x-2">
                  <button onClick={onGoDiff} className="px-3 py-1.5 rounded-xl text-xs text-app-muted hover:text-white transition">
                    Ver Diff
                  </button>
                  {!plan.approvedByUser ? (
                    <button
                      onClick={onApprove}
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-app-surfaceHover hover:bg-app-card text-white font-medium text-xs shadow-apple transition flex items-center space-x-2 disabled:opacity-50"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aprobar Plan</span>
                    </button>
                  ) : (
                    <button
                      onClick={onImplement}
                      disabled={busy}
                      className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-xs shadow-apple transition flex items-center space-x-2 disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5 fill-white" />
                      <span>Ejecutar en Worktree</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="p-4 md:px-8 md:pb-6 border-subtle-t">
        <div className="max-w-3xl w-full mx-auto flex items-center space-x-3 bg-app-card border-subtle rounded-2xl px-4 py-3 shadow-apple focus-within:border-indigo-500/50 transition">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Instruye al Conductor…"
            className="bg-transparent text-sm text-white placeholder-app-subtle flex-1 outline-none"
          />
          <button
            onClick={submit}
            disabled={busy}
            className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
