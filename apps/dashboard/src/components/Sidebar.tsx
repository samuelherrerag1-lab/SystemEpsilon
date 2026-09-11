import {
  Plus,
  Compass,
  Share2,
  GitMerge,
  Code2,
  ShieldCheck,
  Cpu,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type { ChatSession, Project } from '@epsilon/contracts';
import type { AppView } from '../lib/views.js';

interface Props {
  view: AppView;
  onView: (v: AppView) => void;
  project: Project | null;
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (s: ChatSession) => void;
  onNewSession: () => void;
  modelLabel: string;
  onOpenModels: () => void;
  onOpenCmd: () => void;
  onOpenTools: () => void;
  hadesHealthy: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV: Array<{ id: AppView; label: string; badge?: string; Icon: typeof Compass; color: string }> = [
  { id: 'conductor', label: 'Conductor & Chat', Icon: Compass, color: 'text-indigo-400' },
  { id: 'vault', label: 'Obsidian Graph Vault', badge: 'Graphiti', Icon: Share2, color: 'text-purple-400' },
  { id: 'swarm', label: 'Swarm DAG & Tareas', Icon: GitMerge, color: 'text-cyan-400' },
  { id: 'diffstudio', label: 'Diff Studio', Icon: Code2, color: 'text-blue-400' },
  { id: 'hadeslab', label: 'Hades QA Lab', Icon: ShieldCheck, color: 'text-emerald-400' },
];

function groupSessions(sessions: ChatSession[]): Array<{ label: string; items: ChatSession[] }> {
  const now = Date.now();
  const today: ChatSession[] = [];
  const week: ChatSession[] = [];
  const older: ChatSession[] = [];
  for (const s of sessions) {
    const age = now - new Date(s.createdAt).getTime();
    if (age < 24 * 3600_000) today.push(s);
    else if (age < 7 * 24 * 3600_000) week.push(s);
    else older.push(s);
  }
  return [
    { label: 'Hoy', items: today },
    { label: 'Esta Semana', items: week },
    { label: 'Anteriores', items: older },
  ].filter((g) => g.items.length > 0);
}

export function Sidebar({
  view,
  onView,
  project,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewSession,
  modelLabel,
  onOpenModels,
  onOpenCmd,
  onOpenTools,
  hadesHealthy,
  mobileOpen,
  onCloseMobile,
}: Props) {
  return (
    <>
      {mobileOpen && <div className="md:hidden fixed inset-0 bg-black/60 z-40 modal-backdrop" onClick={onCloseMobile} />}
      <aside
        className={`fixed md:static inset-y-0 left-0 z-50 w-72 bg-app-sidebar border-subtle-r flex flex-col justify-between shrink-0 transition-transform duration-300 ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } shadow-apple`}
      >
        <div className="p-3.5 space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center space-x-2.5">
              <div className="w-7 h-7 rounded-xl bg-gradient-to-tr from-indigo-500 via-indigo-600 to-violet-600 flex items-center justify-center font-mono font-bold text-white text-xs shadow-md">
                ε
              </div>
              <div>
                <div className="font-semibold text-sm tracking-tight text-white leading-none">SystemEpsilon</div>
                <div className="text-[10px] text-app-muted mt-1 font-mono flex items-center space-x-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span>Keyless Engine</span>
                </div>
              </div>
            </div>
            <button onClick={onCloseMobile} className="md:hidden p-1.5 rounded-lg text-app-muted hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <button
            onClick={onNewSession}
            className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white text-xs font-semibold flex items-center justify-between transition shadow-apple"
          >
            <span className="flex items-center space-x-2">
              <Plus className="w-4 h-4" />
              <span>Nueva Sesión de Conductor</span>
            </span>
            <kbd className="text-[10px] font-mono text-indigo-200/80 bg-black/20 px-1.5 py-0.5 rounded">⌘N</kbd>
          </button>

          <nav className="space-y-0.5 text-xs pt-1">
            {NAV.map(({ id, label, badge, Icon, color }) => (
              <button
                key={id}
                onClick={() => onView(id)}
                className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between transition ${
                  view === id ? 'bg-app-card border-subtle text-white font-medium' : 'hover:bg-app-surfaceHover text-app-muted hover:text-white'
                }`}
              >
                <span className="flex items-center space-x-2">
                  <Icon className={`w-4 h-4 ${color}`} />
                  <span>{label}</span>
                </span>
                {badge && (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40">
                    {badge}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </div>

        <div className="flex-1 px-3 py-1 overflow-y-auto space-y-3 text-xs border-subtle-t">
          {!project && <p className="px-1 py-2 text-app-subtle">Registra un proyecto para empezar.</p>}
          {groupSessions(sessions).map((group) => (
            <div key={group.label}>
              <div className="px-1 py-1 text-[10px] font-semibold text-app-subtle uppercase tracking-wider">{group.label}</div>
              <div className="space-y-1">
                {group.items.map((s) => (
                  <button
                    key={s.id}
                    onClick={() => onSelectSession(s)}
                    className={`w-full text-left p-2 rounded-xl flex flex-col space-y-1 transition ${
                      s.id === activeSessionId ? 'bg-app-card border-subtle text-white' : 'hover:bg-app-surfaceHover text-app-muted hover:text-app-text'
                    }`}
                  >
                    <span className="font-medium text-xs truncate">Sesión {s.id.slice(0, 8)}</span>
                    <span className="flex items-center justify-between text-[10px] text-app-subtle font-mono">
                      <span>{s.phase}</span>
                      <span>{new Date(s.createdAt).toLocaleDateString()}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="p-3.5 border-subtle-t bg-app-sidebar/70 space-y-2.5">
          <button
            onClick={onOpenModels}
            className="w-full p-2 rounded-xl bg-app-surface hover:bg-app-surfaceHover border-subtle transition flex items-center justify-between group"
          >
            <div className="flex items-center space-x-2 min-w-0">
              <div className="w-6 h-6 rounded-lg bg-indigo-500/10 text-indigo-400 flex items-center justify-center border border-indigo-500/20">
                <Cpu className="w-3.5 h-3.5" />
              </div>
              <div className="truncate text-left">
                <div className="text-[9px] text-app-subtle uppercase font-mono">Builder Activo</div>
                <div className="text-xs font-semibold text-white truncate">{modelLabel}</div>
              </div>
            </div>
            <SlidersHorizontal className="w-3.5 h-3.5 text-app-subtle group-hover:text-white transition" />
          </button>

          <div className="flex items-center justify-between text-[11px] text-app-muted px-1 font-mono">
            <span className="flex items-center space-x-1.5">
              <span className={`w-2 h-2 rounded-full ${hadesHealthy ? 'bg-emerald-400' : 'bg-amber-400'}`} />
              <span>Hades QA :8787</span>
            </span>
            <span className="flex items-center space-x-2">
              <button onClick={onOpenTools} className="hover:text-white transition" title="Herramientas & MCP">
                herramientas
              </button>
              <button onClick={onOpenCmd} className="hover:text-white transition">
                ⌘K
              </button>
            </span>
          </div>
        </div>
      </aside>
    </>
  );
}
