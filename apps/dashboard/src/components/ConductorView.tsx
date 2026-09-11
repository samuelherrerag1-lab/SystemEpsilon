import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { ShieldCheck, Check, Loader2, Play, ClipboardList, Maximize2, ArrowUp, Lock } from 'lucide-react';
import type { ChatMessage, ExecutionPlan } from '@epsilon/contracts';

interface Props {
  messages: ChatMessage[];
  streamingText: string;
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

export function ConductorView({
  messages,
  streamingText,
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
  const submit = () => {
    const v = text.trim();
    if (!v || busy) return;
    onSend(v);
    setText('');
  };

  return (
    <div className="app-view view-enter absolute inset-0 flex flex-col justify-between overflow-y-auto p-4 md:p-8">
      <div className="max-w-3xl w-full mx-auto space-y-6">
        {messages.length === 0 && (
          <p className="text-sm text-app-muted">Describe el requerimiento en lenguaje natural para iniciar la entrevista.</p>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex items-start space-x-4">
              <div className="w-8 h-8 rounded-full bg-app-card border-subtle flex items-center justify-center font-semibold text-xs text-white shrink-0 mt-0.5">
                S
              </div>
              <div className="space-y-1 flex-1">
                <div className="text-xs font-semibold text-app-muted">Sam (Usuario)</div>
                <div className="text-sm text-app-text leading-relaxed whitespace-pre-wrap">{m.content}</div>
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex items-start space-x-4">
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

        {streamingText.length > 0 && (
          <div className="flex items-start space-x-4">
            <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-indigo-600 to-violet-600 flex items-center justify-center font-mono font-bold text-xs text-white shrink-0 mt-0.5 shadow-md">
              ε
            </div>
            <div className="flex-1 text-sm text-app-muted prose prose-invert prose-sm max-w-none">
              <ReactMarkdown>{streamingText}</ReactMarkdown>
              <span className="inline-block w-1.5 h-3.5 bg-indigo-400 animate-pulse align-middle ml-0.5" />
            </div>
          </div>
        )}

        {specReady && !plan && (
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
          <div className="rounded-2xl bg-app-card border-subtle p-5 md:p-6 space-y-4 shadow-apple-card">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between border-subtle-b pb-4 gap-2">
              <div>
                <div className="flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-400" />
                  <h3 className="text-base font-semibold text-white tracking-tight">Plan de Ejecución</h3>
                </div>
                <p className="text-xs text-app-muted mt-0.5">{plan.summary.slice(0, 140)}</p>
              </div>
              <span className={`self-start sm:self-auto px-2.5 py-1 rounded-full font-mono text-xs border ${
                plan.approvedByUser
                  ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                  : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
              }`}>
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

      <div className="max-w-3xl w-full mx-auto pt-4">
        <div className="flex items-center space-x-3 bg-app-card border-subtle rounded-2xl px-4 py-3 shadow-apple focus-within:border-indigo-500/50 transition">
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
          <button onClick={submit} disabled={busy} className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition disabled:opacity-50">
            <ArrowUp className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
