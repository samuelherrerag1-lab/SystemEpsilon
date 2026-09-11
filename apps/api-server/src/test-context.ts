import { randomUUID } from 'node:crypto';
import type { ArchitectChunk, ArchitectLlmPort, ExecutionAgentPort, ModelCatalogPort, PlanningAgentPort, ProviderCatalog } from '@epsilon/opencode';
import { GitWorktreeSnapshotIsolator } from '@epsilon/isolation';
import { HadesClient } from '@epsilon/hades';
import { MemoryEventLog, MemoryRepository } from '@epsilon/persistence';
import type { QualityGateResult } from '@epsilon/contracts';
import type { QualityGatePort } from '@epsilon/verification';
import { loadConfig } from './config.js';
import type { AppContext } from './context.js';

/** Contexto de pruebas: persistencia en memoria y adaptadores stub (sin red). */
export function createTestContext(): AppContext {
  const repo = new MemoryRepository();
  const events = new MemoryEventLog();

  const architect: ArchitectLlmPort = {
    async *chatArchitectStream(): AsyncIterable<ArchitectChunk> {
      yield { type: 'reasoning', text: 'analizando el requerimiento' };
      yield { type: 'tool', tool: { name: 'read', title: 'leer package.json', status: 'completed' } };
      yield { type: 'text', text: 'Especificación:' };
      yield { type: 'text', text: '\n```spec\n# Demo\n## Problema\nX\n```' };
    },
  };
  const planner: PlanningAgentPort = {
    async generatePlan() {
      return {
        draft: {
          summary: 'Plan de prueba',
          risks: [],
          steps: [
            { title: 'Paso uno', description: 'hacer a', filesToTouch: ['src/a.ts'], dependsOn: [] },
            { title: 'Paso dos', description: 'hacer b', filesToTouch: ['src/b.ts'], dependsOn: ['Paso uno'] },
          ],
          rawMarkdown: '',
        },
        raw: '',
      };
    },
  };
  const executor: ExecutionAgentPort = {
    async executeBuild(_input, sink) {
      sink({ runId: _input.runId, seq: 0, type: 'text', at: new Date().toISOString(), text: 'ok' });
      return { modifiedFiles: ['src/a.ts'], exitCode: 0 };
    },
    async abort() {
      /* noop */
    },
  };
  const models: ModelCatalogPort = {
    async listModels(): Promise<ProviderCatalog> {
      return { providers: [], defaults: {} };
    },
    async listAgents() {
      return [];
    },
  };
  const gate: QualityGatePort = {
    async verify(input): Promise<QualityGateResult> {
      return {
        id: randomUUID(),
        buildRunId: input.runId,
        hadesRunId: 'internal',
        healthScore: 100,
        threshold: input.threshold ?? 85,
        passed: true,
        dimensions: { architecture: 100, visual: 100, feedback: 100, accessibility: 100 },
        findings: [],
        attempt: 1,
        createdAt: new Date().toISOString(),
      };
    },
  };

  return {
    config: loadConfig(),
    transport: 'cli',
    models,
    planner,
    executor,
    architect,
    gate,
    isolator: new GitWorktreeSnapshotIsolator('.epsilon'),
    hades: new HadesClient('http://127.0.0.1:0'),
    repo,
    events,
    persistence: 'memory',
    close: async () => undefined,
  };
}
