import { FolderGit2, ChevronDown, ChevronRight, FolderPlus, ShieldCheck, Search, MessageSquare, ListChecks, Terminal, LayoutDashboard, Share2 } from 'lucide-react';
import type { Project } from '@epsilon/contracts';

export type Stage = 'interview' | 'plan' | 'build' | 'gate';
export type PanelKey = 'chat' | 'plan' | 'stream';
export type AppView = 'conductor' | 'vault';

interface Props {
  project: Project | null;
  projectPath: string;
  onProjectPath: (v: string) => void;
  onRegister: () => void;
  stage: Stage;
  modelLabel: string;
  gateScore: number | null;
  onOpenModal: (m: 'models' | 'gate' | 'cmd' | 'spec') => void;
  panels: Record<PanelKey, boolean>;
  onTogglePanel: (p: PanelKey) => void;
  view: AppView;
  onView: (v: AppView) => void;
}

const STAGES: Array<{ id: Stage; label: string }> = [
  { id: 'interview', label: '1. Entrevista' },
  { id: 'plan', label: '2. Plan' },
  { id: 'build', label: '3. Build Aislado' },
  { id: 'gate', label: '4. Verificación' },
];

const stageIndex = (s: Stage): number => STAGES.findIndex((x) => x.id === s);

export function TopBar({ project, projectPath, onProjectPath, onRegister, stage, modelLabel, gateScore, onOpenModal, panels, onTogglePanel, view, onView }: Props) {
  const current = stageIndex(stage);

  return (
    <header className="h-12 bg-brand-bg hairline-b flex items-center justify-between px-4 z-40 shrink-0">
      <div className="flex items-center space-x-3">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 rounded-md bg-gradient-to-tr from-indigo-500 to-violet-500 flex items-center justify-center font-mono font-bold text-white text-xs">
            ε
          </div>
          <span className="font-semibold tracking-tight text-sm text-white">SystemEpsilon</span>
        </div>
        <span className="text-zinc-700">/</span>

        {project ? (
          <span className="flex items-center space-x-1.5 px-2 py-1 text-xs font-mono text-zinc-300">
            <FolderGit2 className="w-3.5 h-3.5 text-zinc-400" />
            <span>{project.name}</span>
            <span className="text-zinc-500 text-[10px]">{project.isGitRepo ? 'git' : 'fs'}</span>
          </span>
        ) : (
          <div className="flex items-center space-x-1.5">
            <input
              value={projectPath}
              onChange={(e) => onProjectPath(e.target.value)}
              placeholder="Ruta del proyecto…"
              className="w-64 bg-zinc-900 hairline rounded-md px-2 py-1 text-xs text-white placeholder-zinc-500 outline-none focus:border-zinc-700"
            />
            <button
              onClick={onRegister}
              className="flex items-center space-x-1 px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-200 text-xs hairline transition"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>Abrir</span>
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center space-x-1 bg-zinc-950/80 hairline px-2 py-1 rounded-full text-xs">
        {STAGES.map((s, i) => {
          const active = i === current;
          const done = i < current;
          return (
            <span key={s.id} className="flex items-center">
              {i > 0 && <ChevronRight className="w-3 h-3 text-zinc-600 mx-0.5" />}
              <span
                className={`px-2 py-0.5 rounded-full font-medium flex items-center space-x-1 ${
                  active
                    ? 'bg-violet-950/40 text-violet-300 hairline border-violet-700/40'
                    : done
                      ? 'bg-zinc-800/70 text-zinc-300'
                      : 'text-zinc-500'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    active ? 'bg-violet-400 animate-pulse' : done ? 'bg-emerald-400' : 'bg-zinc-700'
                  }`}
                />
                <span>{s.label}</span>
              </span>
            </span>
          );
        })}
      </div>

      <div className="flex items-center space-x-2">
        <button
          onClick={() => onOpenModal('gate')}
          className={`flex items-center space-x-1.5 px-2.5 py-1 rounded text-xs transition hairline ${
            gateScore === null
              ? 'bg-zinc-900 text-zinc-400 border-zinc-800'
              : gateScore >= 85
                ? 'bg-emerald-950/30 text-emerald-400 border-emerald-800/30'
                : 'bg-amber-950/30 text-amber-300 border-amber-800/30'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span className="font-mono font-medium">{gateScore === null ? 'QA —' : `QA ${gateScore}%`}</span>
        </button>

        <button
          onClick={() => onOpenModal('models')}
          className="flex items-center space-x-1.5 px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hairline text-xs transition"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-indigo-400" />
          <span className="font-mono">{modelLabel}</span>
          <ChevronDown className="w-3 h-3 text-zinc-500" />
        </button>

        <button
          onClick={() => onOpenModal('cmd')}
          className="p-1.5 rounded hover:bg-zinc-800 text-zinc-400 hover:text-white transition"
          title="Paleta de Comandos"
        >
          <Search className="w-3.5 h-3.5" />
        </button>

        <div className="h-3 w-px bg-zinc-800" />

        <div className="flex items-center space-x-0.5 bg-zinc-900/90 hairline p-0.5 rounded">
          <button
            onClick={() => onView('conductor')}
            className={`p-1 rounded transition ${view === 'conductor' ? 'bg-zinc-800 text-white' : 'text-zinc-500'} hover:bg-zinc-800`}
            title="Conductor"
          >
            <LayoutDashboard className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onView('vault')}
            className={`p-1 rounded transition ${view === 'vault' ? 'bg-purple-900/50 text-purple-200' : 'text-zinc-500'} hover:bg-zinc-800`}
            title="Vault / Graphiti"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center space-x-0.5 bg-zinc-900/90 hairline p-0.5 rounded">
          {([
            ['chat', MessageSquare],
            ['plan', ListChecks],
            ['stream', Terminal],
          ] as const).map(([key, Icon]) => (
            <button
              key={key}
              onClick={() => onTogglePanel(key)}
              className={`p-1 rounded transition ${panels[key] ? 'text-zinc-200' : 'text-zinc-600'} hover:bg-zinc-800`}
            >
              <Icon className="w-3.5 h-3.5" />
            </button>
          ))}
        </div>
      </div>
    </header>
  );
}

export { stageIndex };
