import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface EpsilonConfig {
  port: number;
  dashboardPort: number;
  databaseUrl: string;
  opencode: {
    transport: 'server' | 'cli' | 'auto';
    serverUrl: string;
    bin: string;
    password?: string;
    configDir: string;
    runtimeConfig: string;
    enableMcp: boolean;
  };
  architect: { providerId: string; modelId: string };
  hades: { url: string; managed: boolean; allowedRoots: string[] };
  quality: { threshold: number; maxAttempts: number };
  isolation: { mode: string; snapshotDir: string; epsilonDir: string };
  eventsRetentionDays: number;
}

export function loadConfig(env = process.env): EpsilonConfig {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const repoRoot = path.resolve(here, '..', '..', '..');
  const defaultConfigDir = path.join(repoRoot, '.opencode');

  return {
    port: Number(env.EPSILON_API_PORT ?? 8790),
    dashboardPort: Number(env.EPSILON_DASHBOARD_PORT ?? 5174),
    databaseUrl: env.DATABASE_URL ?? 'postgres://postgres:postgres@localhost:5432/epsilon',
    opencode: {
      transport: (env.OPENCODE_TRANSPORT as EpsilonConfig['opencode']['transport']) ?? 'auto',
      serverUrl: env.OPENCODE_SERVER_URL ?? 'http://127.0.0.1:4096',
      bin: env.OPENCODE_BIN ?? 'opencode',
      password: env.OPENCODE_SERVER_PASSWORD,
      configDir: env.OPENCODE_CONFIG_DIR ?? defaultConfigDir,
      runtimeConfig: env.OPENCODE_RUNTIME_CONFIG ?? path.join(repoRoot, 'config', 'opencode-runtime.json'),
      enableMcp: env.OPENCODE_ENABLE_MCP === 'true',
    },
    architect: {
      providerId: env.ARCHITECT_PROVIDER ?? 'opencode',
      modelId: env.ARCHITECT_MODEL ?? '',
    },
    hades: {
      url: env.HADES_URL ?? 'http://127.0.0.1:8787',
      managed: env.HADES_MANAGED === 'true',
      allowedRoots: (env.HADES_ALLOWED_ROOTS ?? '').split(';').filter(Boolean),
    },
    quality: {
      threshold: Number(env.QUALITY_THRESHOLD ?? 85),
      maxAttempts: Number(env.QUALITY_MAX_ATTEMPTS ?? 3),
    },
    isolation: {
      mode: env.ISOLATION_MODE ?? 'git-worktree+snapshot',
      snapshotDir: env.SNAPSHOT_DIR ?? '.epsilon/snapshots',
      epsilonDir: '.epsilon',
    },
    eventsRetentionDays: Number(env.EVENTS_RETENTION_DAYS ?? 30),
  };
}
