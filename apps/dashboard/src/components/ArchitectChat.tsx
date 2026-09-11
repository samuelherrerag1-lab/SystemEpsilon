import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Sparkles, ArrowUp, Maximize2, ClipboardList } from 'lucide-react';
import type { ChatMessage } from '@epsilon/contracts';

interface Props {
  messages: ChatMessage[];
  streamingText: string;
  phase: string;
  canRequestPlan: boolean;
  busy: boolean;
  onSend: (text: string) => void;
  onRequestPlan: () => void;
  onOpenSpec: () => void;
}

export function ArchitectChat({ messages, streamingText, phase, canRequestPlan, busy, onSend, onRequestPlan, onOpenSpec }: Props) {
  const [text, setText] = useState('');

  const submit = () => {
    const value = text.trim();
    if (value.length === 0 || busy) return;
    onSend(value);
    setText('');
  };

  const lastSpec = [...messages].reverse().find((m) => m.specCandidate);

  return (
    <section className="panel-transition w-full flex flex-col bg-brand-bg h-full">
      <div className="h-9 px-3.5 flex items-center justify-between hairline-b bg-brand-surface/50 text-xs">
        <div className="flex items-center space-x-2 text-zinc-300 font-medium">
          <Sparkles className="w-3.5 h-3.5 text-violet-400" />
          <span>Arquitecto Cognitivo</span>
        </div>
        <span className="text-[10px] font-mono text-zinc-500">{phase} · edit: deny</span>
      </div>

      <div className="flex-1 p-3.5 overflow-y-auto space-y-3.5 text-xs">
        {messages.length === 0 && (
          <p className="text-zinc-500">Describe la idea en lenguaje natural. El arquitecto hará preguntas y emitirá una spec.</p>
        )}
        {messages.map((m) =>
          m.role === 'user' ? (
            <div key={m.id} className="flex flex-col items-end">
              <div className="max-w-[92%] bg-zinc-900 hairline rounded-2xl rounded-tr-sm p-3 text-zinc-200 leading-relaxed whitespace-pre-wrap">
                {m.content}
              </div>
            </div>
          ) : (
            <div key={m.id} className="flex flex-col items-start">
              <div className="max-w-[95%] bg-brand-surface hairline rounded-2xl rounded-tl-sm p-3 text-zinc-300 space-y-2 leading-relaxed">
                <div className="flex items-center justify-between border-b border-zinc-800/80 pb-1.5 text-[11px] font-mono text-violet-300">
                  <span>Staff Architect</span>
                  <span className="text-zinc-500">{m.phase}</span>
                </div>
                <div className="prose prose-invert prose-xs max-w-none [&_pre]:overflow-x-auto">
                  <ReactMarkdown>{m.content}</ReactMarkdown>
                </div>
                {m.specCandidate && (
                  <button
                    onClick={onOpenSpec}
                    className="mt-1 px-2 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-medium transition flex items-center space-x-1"
                  >
                    <Maximize2 className="w-3 h-3" />
                    <span>Ver Especificación Completa</span>
                  </button>
                )}
              </div>
            </div>
          ),
        )}
        {streamingText.length > 0 && (
          <div className="flex flex-col items-start">
            <div className="max-w-[95%] bg-brand-surface hairline rounded-2xl rounded-tl-sm p-3 text-zinc-300">
              <div className="prose prose-invert prose-xs max-w-none">
                <ReactMarkdown>{streamingText}</ReactMarkdown>
                <span className="inline-block w-1.5 h-3 bg-violet-400 animate-pulse align-middle ml-0.5" />
              </div>
            </div>
          </div>
        )}
        {lastSpec && canRequestPlan && (
          <button
            onClick={onRequestPlan}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50"
          >
            <ClipboardList className="w-3.5 h-3.5" /> Solicitar Plan a OpenCode
          </button>
        )}
      </div>

      <div className="p-2.5 hairline-t bg-brand-surface/40">
        <div className="flex items-center space-x-2 bg-zinc-900 hairline rounded-lg px-2.5 py-1.5 focus-within:border-zinc-700 transition">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                submit();
              }
            }}
            placeholder="Escribe al arquitecto..."
            className="bg-transparent text-xs text-white placeholder-zinc-500 flex-1 outline-none"
          />
          <button onClick={submit} disabled={busy} className="p-1 rounded bg-violet-600 hover:bg-violet-500 text-white transition disabled:opacity-50">
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
