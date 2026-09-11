import { Menu, Share2, Search, GitBranch } from 'lucide-react';
import type { Project } from '@epsilon/contracts';

interface Props {
  project: Project | null;
  sessionTitle: string;
  specTag: string;
  stage: string;
  gateScore: number | null;
  onOpenVault: () => void;
  onOpenHades: () => void;
  onOpenCmd: () => void;
  onToggleWorktree: () => void;
  onOpenMenu: () => void;
}

export function TopBar({
  project,
  sessionTitle,
  specTag,
  stage,
  gateScore,
  onOpenVault,
  onOpenHades,
  onOpenCmd,
  onToggleWorktree,
  onOpenMenu,
}: Props) {
  return (
    <header className="h-13 px-4 md:px-6 py-2.5 flex items-center justify-between border-subtle-b frosted-glass z-20 shrink-0">
      <div className="flex items-center space-x-3 min-w-0">
        <button onClick={onOpenMenu} className="md:hidden p-2 rounded-xl bg-app-surface text-app-muted hover:text-white">
          <Menu className="w-4 h-4" />
        </button>
        <div className="flex items-center space-x-2 text-xs min-w-0">
          <span className="font-medium text-app-muted truncate">{project?.name ?? 'SystemEpsilon'}</span>
          <span className="text-app-subtle">/</span>
          <span className="font-medium text-white truncate">{sessionTitle}</span>
          <span className="px-2 py-0.5 rounded-full bg-violet-500/10 text-violet-400 border border-violet-500/20 font-mono text-[10px] shrink-0">
            {specTag}
          </span>
          <span className="hidden lg:inline text-[10px] font-mono text-app-subtle">{stage}</span>
        </div>
      </div>

      <div className="flex items-center space-x-2.5">
        <button
          onClick={onOpenVault}
          className="px-3 py-1 rounded-full bg-purple-950/30 hover:bg-purple-900/40 text-purple-300 border border-purple-800/40 text-xs font-medium flex items-center space-x-1.5 transition"
        >
          <Share2 className="w-3 h-3 text-purple-400" />
          <span className="hidden sm:inline">Obsidian Vault</span>
        </button>

        <button
          onClick={onOpenHades}
          className="px-2.5 py-1 rounded-full bg-emerald-950/30 hover:bg-emerald-900/40 text-emerald-400 border border-emerald-800/30 text-xs font-medium flex items-center space-x-1.5 transition"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
          <span className="font-mono">{gateScore === null ? 'QA —' : `${gateScore}%`}</span>
        </button>

        <button
          onClick={onOpenCmd}
          className="p-2 rounded-xl bg-app-surface hover:bg-app-surfaceHover border-subtle text-app-muted hover:text-white transition"
          title="Buscar / Comandos (Ctrl+K)"
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          onClick={onToggleWorktree}
          className="p-2 rounded-xl bg-app-surface hover:bg-app-surfaceHover border-subtle text-app-muted hover:text-white transition"
          title="Worktrees activos"
        >
          <GitBranch className="w-4 h-4 text-emerald-400" />
        </button>
      </div>
    </header>
  );
}
