import { GitWorktreeSnapshotIsolator } from '@epsilon/isolation';
import { HadesClient } from '@epsilon/hades';
import {
  OpencodeCliAdapter,
  OpencodeServerAdapter,
  type ArchitectLlmPort,
  type ExecutionAgentPort,
  type ModelCatalogPort,
  type PlanningAgentPort,
} from '@epsilon/opencode';
import { loadConfig, type EpsilonConfig } from './config.js';

export interface AppContext {
  config: EpsilonConfig;
  models: ModelCatalogPort;
  planner: PlanningAgentPort;
  executor: ExecutionAgentPort;
  architect: ArchitectLlmPort;
  isolator: GitWorktreeSnapshotIsolator;
  hades: HadesClient;
  transport: 'server' | 'cli';
}

async function resolveTransport(config: EpsilonConfig): Promise<'server' | 'cli'> {
  if (config.opencode.transport === 'server') return 'server';
  if (config.opencode.transport === 'cli') return 'cli';
  const server = new OpencodeServerAdapter(config.opencode.serverUrl, config.opencode.password);
  try {
    const health = await server.health();
    return health.healthy ? 'server' : 'cli';
  } catch {
    return 'cli';
  }
}

export async function createContext(): Promise<AppContext> {
  const config = loadConfig();
  const transport = await resolveTransport(config);
  const adapter =
    transport === 'server'
    ? new OpencodeServerAdapter(config.opencode.serverUrl, config.opencode.password)
    : new OpencodeCliAdapter({ bin: config.opencode.bin, configDir: config.opencode.configDir });

  return {
    config,
    transport,
    models: adapter,
    planner: adapter,
    executor: adapter,
    architect: adapter,
    isolator: new GitWorktreeSnapshotIsolator(config.isolation.epsilonDir),
    hades: new HadesClient(config.hades.url),
  };
}
