import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Send, ClipboardList } from 'lucide-react';
import type { ChatMessage } from '@epsilon/contracts';

interface Props {
  messages: ChatMessage[];
  streamingText: string;
  phase: string;
  canRequestPlan: boolean;
  busy: boolean;
  onSend: (text: string) => void;
  onRequestPlan: () => void;
}

export function ArchitectChat({ messages, streamingText, phase, canRequestPlan, busy, onSend, onRequestPlan }: Props) {
  const [text, setText] = useState('');

  const submit = () => {
    const value = text.trim();
    if (value.length === 0 || busy) return;
    onSend(value);
    setText('');
  };

  return (
    <section className="flex flex-col h-full min-h-0 surface rounded-xl overflow-hidden">
      <header className="flex items-center justify-between px-4 py-3 border-b hairline">
        <h2 className="text-sm font-semibold tracking-tight">1 · Architect Chat</h2>
        <span className="text-[10px] uppercase tracking-widest text-slate-400">{phase}</span>
      </header>

      <div className="flex-1 overflow-y-auto scroll-thin px-4 py-3 space-y-3 min-h-0">
        {messages.length === 0 && (
          <p className="text-xs text-slate-500">
            Describe la idea en lenguaje natural. El arquitecto hará preguntas y emitirá una spec.
          </p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
              m.role === 'user' ? 'bg-emerald-500/10 border border-emerald-500/20' : 'surface-2'
            }`}
          >
            <div className="prose prose-invert prose-xs max-w-none [&_pre]:overflow-x-auto">
              <ReactMarkdown>{m.content}</ReactMarkdown>
            </div>
          </div>
        ))}
        {streamingText.length > 0 && (
          <div className="rounded-lg px-3 py-2 text-xs leading-relaxed surface-2 border-sky-400/20">
            <div className="prose prose-invert prose-xs max-w-none [&_pre]:overflow-x-auto">
              <ReactMarkdown>{streamingText}</ReactMarkdown>
              <span className="inline-block w-1.5 h-3 bg-sky-300 animate-pulse align-middle ml-0.5" />
            </div>
          </div>
        )}
      </div>

      {canRequestPlan && (
        <div className="px-4 pb-2">
          <button
            onClick={onRequestPlan}
            disabled={busy}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium bg-sky-500/15 border border-sky-400/30 text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
          >
            <ClipboardList className="w-3.5 h-3.5" /> Solicitar Plan a OpenCode
          </button>
        </div>
      )}

      <div className="flex items-center gap-2 px-3 py-3 border-t hairline">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              submit();
            }
          }}
          placeholder="Escribe tu requerimiento…"
          className="flex-1 bg-transparent border hairline rounded-lg px-3 py-2 text-xs outline-none focus:border-sky-400/40"
        />
        <button
          onClick={submit}
          disabled={busy}
          aria-label="Enviar"
          className="p-2 rounded-lg surface-2 border hairline hover:border-sky-400/40 disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
        </button>
      </div>
    </section>
  );
}
