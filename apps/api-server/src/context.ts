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
import { createRepository, type EpsilonRepository, type EventLogPort } from '@epsilon/persistence';
import { InternalVerificationGate, type QualityGatePort } from '@epsilon/verification';
import { loadConfig, type EpsilonConfig } from './config.js';

export interface AppContext {
  config: EpsilonConfig;
  models: ModelCatalogPort;
  planner: PlanningAgentPort;
  executor: ExecutionAgentPort;
  architect: ArchitectLlmPort;
  gate: QualityGatePort;
  isolator: GitWorktreeSnapshotIsolator;
  hades: HadesClient;
  repo: EpsilonRepository;
  events: EventLogPort;
  persistence: 'postgres' | 'memory';
  transport: 'server' | 'cli';
  close: () => Promise<void>;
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
    : new OpencodeCliAdapter({
        bin: config.opencode.bin,
        configDir: config.opencode.configDir,
        runtimeConfig: config.opencode.enableMcp ? config.opencode.runtimeConfig : undefined,
      });

  const persistence = await createRepository(config.databaseUrl);

  return {
    config,
    transport,
    models: adapter,
    planner: adapter,
    executor: adapter,
    architect: adapter,
    gate: new InternalVerificationGate(),
    isolator: new GitWorktreeSnapshotIsolator(config.isolation.epsilonDir),
    hades: new HadesClient(config.hades.url),
    repo: persistence.repo,
    events: persistence.events,
    persistence: persistence.kind,
    close: persistence.close,
  };
}
