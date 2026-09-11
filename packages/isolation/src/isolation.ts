import { execFile } from 'node:child_process';
import { copyFile, mkdir, readdir, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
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
  cleanup(projectPath: string, info: IsolationInfo, keep: boolean): Promise<void>;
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

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** Reintenta con backoff exponencial (tolera EBUSY/EPERM transitorios en NTFS). */
export async function retryWithBackoff<T>(fn: () => Promise<T>, attempts = 6, baseMs = 150): Promise<T> {
  let last: unknown;
  for (let i = 0; i < attempts; i += 1) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      await sleep(baseMs * 2 ** i);
    }
  }
  throw last;
}

function snapshotFilter(src: string): boolean {
  return !IGNORED.has(path.basename(src));
}

/**
 * Copia recursiva asíncrona que respeta la ignore-list. El destino vive dentro
 * del proyecto, por eso se omite el subtree `.epsilon`.
 */
async function copyTree(src: string, dest: string, filter: (src: string) => boolean): Promise<void> {
  await mkdir(dest, { recursive: true });
  const entries = await readdir(src, { withFileTypes: true });
  for (const entry of entries) {
    const from = path.join(src, entry.name);
    if (!filter(from)) continue;
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) await copyTree(from, to, filter);
    else if (entry.isFile()) await copyFile(from, to);
  }
}

/**
 * Aislamiento de build con git worktree + snapshot de archivos (ADR-0005 / docs/08).
 * Windows-hardened: `git worktree remove --force`, `git branch -D`, `worktree prune`
 * y reintentos con backoff (EBUSY/EPERM). Keyless.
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

    const snapshotPath = path.join(this.epsilonPath(projectPath), 'snapshots', runId);
    await copyTree(projectPath, snapshotPath, snapshotFilter);
    info.snapshotPath = snapshotPath;

    let workdir = projectPath;
    if (isGit) {
      const worktreePath = path.join(this.epsilonPath(projectPath), 'worktrees', runId);
      const branch = `epsilon/${runId}`;
      await mkdir(path.dirname(worktreePath), { recursive: true });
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

  /** Limpieza tolerante: elimina el worktree con git y borra la rama temporal. */
  async cleanup(projectPath: string, info: IsolationInfo, keep: boolean): Promise<void> {
    if (keep) return;
    if (info.worktreePath) {
      await retryWithBackoff(async () => {
        try {
          await execFileAsync('git', ['worktree', 'remove', '--force', info.worktreePath!], { cwd: projectPath });
        } catch {
          await rm(info.worktreePath!, { recursive: true, force: true });
        }
      }).catch(() => undefined);
    }
    if (info.branch) {
      await execFileAsync('git', ['branch', '-D', info.branch], { cwd: projectPath }).catch(() => undefined);
    }
    await execFileAsync('git', ['worktree', 'prune'], { cwd: projectPath }).catch(() => undefined);
  }

  /** Compat: limpieza directa de un workdir aislado. */
  async finish(workdir: string, keep: boolean): Promise<void> {
    if (keep) return;
    if (workdir.includes(`${path.sep}.epsilon${path.sep}`)) {
      await retryWithBackoff(() => rm(workdir, { recursive: true, force: true })).catch(() => undefined);
    }
  }

  async rollback(projectPath: string, info: IsolationInfo): Promise<void> {
    if (!info.snapshotPath || !existsSync(info.snapshotPath)) return;
    await retryWithBackoff(() => copyTree(info.snapshotPath!, projectPath, snapshotFilter));
  }
}
