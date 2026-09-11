import { execFile } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export type IsolationStrategy = 'git-worktree' | 'snapshot' | 'git-worktree+snapshot';

export interface IsolationInfo {
  strategy: IsolationStrategy;
  worktreePath?: string;
  snapshotPath?: string;
  branch?: string;
  baseCommit?: string;
}

export interface PrepareResult {
  workdir: string;
  info: IsolationInfo;
}

export interface IsolationPort {
  prepare(projectPath: string, runId: string): Promise<PrepareResult>;
  finish(workdir: string, keep: boolean): Promise<void>;
  rollback(projectPath: string, info: IsolationInfo): Promise<void>;
}

const IGNORED = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.vite',
  '.turbo',
  '.pnpm-store',
  '.epsilon',
]);

function snapshotFilter(src: string): boolean {
  const base = path.basename(src);
  return !IGNORED.has(base);
}

/**
 * Aislamiento de build con git worktree + snapshot de sistema de archivos. ADR-0005 / docs/08.
 * Keyless. Nunca toca el árbol principal.
 */
export class GitWorktreeSnapshotIsolator implements IsolationPort {
  constructor(private readonly epsilonDir = '.epsilon') {}

  private epsilonPath(projectPath: string): string {
    return path.join(projectPath, this.epsilonDir);
  }

  private isGitRepo(projectPath: string): boolean {
    return existsSync(path.join(projectPath, '.git'));
  }

  async prepare(projectPath: string, runId: string): Promise<PrepareResult> {
    const isGit = this.isGitRepo(projectPath);
    const strategy: IsolationStrategy = isGit ? 'git-worktree+snapshot' : 'snapshot';
    const info: IsolationInfo = { strategy };

    // Snapshot SIEMPRE (incluye archivos ignorados por git).
    const snapshotPath = path.join(this.epsilonPath(projectPath), 'snapshots', runId);
    mkdirSync(snapshotPath, { recursive: true });
    cpSync(projectPath, snapshotPath, { recursive: true, filter: snapshotFilter });
    info.snapshotPath = snapshotPath;

    let workdir = projectPath;
    if (isGit) {
      const worktreePath = path.join(this.epsilonPath(projectPath), 'worktrees', runId);
      const branch = `epsilon/${runId}`;
      mkdirSync(path.dirname(worktreePath), { recursive: true });
      await execFileAsync('git', ['worktree', 'prune'], { cwd: projectPath }).catch(() => undefined);
      const { stdout } = await execFileAsync('git', ['rev-parse', 'HEAD'], { cwd: projectPath });
      info.baseCommit = stdout.trim();
      await execFileAsync('git', ['worktree', 'add', '-b', branch, worktreePath, 'HEAD'], { cwd: projectPath });
      info.worktreePath = worktreePath;
      info.branch = branch;
      workdir = worktreePath;
    }

    return { workdir, info };
  }

  async finish(workdir: string, keep: boolean): Promise<void> {
    if (keep) return;
    // No borramos el árbol principal; solo worktrees/snapshots viven en .epsilon.
    if (workdir.includes(`${path.sep}.epsilon${path.sep}`)) {
      rmSync(workdir, { recursive: true, force: true });
    }
  }

  async rollback(projectPath: string, info: IsolationInfo): Promise<void> {
    if (!info.snapshotPath) return;
    cpSync(info.snapshotPath, projectPath, {
      recursive: true,
      force: true,
      filter: snapshotFilter,
    });
  }
}
