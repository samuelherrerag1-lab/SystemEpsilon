import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import {
  CertifyRequestSchema,
  ExecuteBuildRequestSchema,
  type AgentRun,
  type QualityGateResult,
} from '@epsilon/contracts';
import type { AppContext } from '../context.js';

function buildPrompt(
  planSummary: string,
  steps: Array<{ title: string; description: string; filesToTouch: string[] }>,
): string {
  const lines = steps
    .map((s, i) => `${i + 1}. ${s.title} — ${s.description} (archivos: ${s.filesToTouch.join(', ') || 'n/a'})`)
    .join('\n');
  return [
    'Ejecuta EXACTAMENTE el plan aprobado, paso a paso, dentro de este directorio de trabajo.',
    'No inventes pasos ni salgas del proyecto.',
    `Objetivo: ${planSummary}`,
    lines,
  ].join('\n');
}

async function runBuild(ctx: AppContext, run: AgentRun, model?: string): Promise<void> {
  const project = await ctx.repo.getProject(run.projectId);
  if (!project) return;
  try {
    run.phase = 'isolating';
    const { workdir, info } = await ctx.isolator.prepare(project.rootPath, run.runId);
    run.isolation = info;
    run.phase = 'running';
    await ctx.repo.saveRun(run);
    void ctx.events.append({ runId: run.runId, type: 'phase', at: new Date().toISOString(), text: 'isolating→running' });

    const plan = run.planId ? await ctx.repo.getPlan(run.planId) : null;
    const result = await ctx.executor.executeBuild(
      {
        planPrompt: buildPrompt(plan?.summary ?? '', plan?.steps ?? []),
        workdir,
        runId: run.runId,
        agent: run.agent,
        model: model ? { providerId: ctx.config.architect.providerId, modelId: model } : undefined,
      },
      (event) => void ctx.events.append(event),
    );

    run.modifiedFiles = result.modifiedFiles;
    run.sessionId = result.sessionId;
    run.phase = 'completed';
  } catch (err) {
    run.phase = 'failed';
    void ctx.events.append({
      runId: run.runId,
      type: 'error',
      at: new Date().toISOString(),
      text: err instanceof Error ? err.message : 'Fallo de build',
    });
    void ctx.events.append({ runId: run.runId, type: 'done', at: new Date().toISOString() });
  } finally {
    run.finishedAt = new Date().toISOString();
    await ctx.repo.saveRun(run);
  }
}

export function buildRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.post('/builds', zValidator('json', ExecuteBuildRequestSchema), async (c) => {
    const { planId, model } = c.req.valid('json');
    const plan = await ctx.repo.getPlan(planId);
    if (!plan) return c.json({ error: 'not_found', message: 'Plan no encontrado' }, 404);
    if (!plan.approvedByUser) {
      return c.json({ error: 'PLAN_NOT_APPROVED', message: 'El plan debe aprobarse antes del build.' }, 422);
    }
    const runId = randomUUID();
    const run: AgentRun = {
      runId,
      kind: 'build',
      projectId: plan.projectId,
      planId: plan.id,
      agent: 'epsilon-builder',
      phase: 'queued',
      isolation: { strategy: 'snapshot' },
      modifiedFiles: [],
      startedAt: new Date().toISOString(),
    };
    await ctx.repo.saveRun(run);
    void runBuild(ctx, run, model);
    return c.json({ runId, status: 'queued', streamUrl: `/api/builds/${runId}/stream` }, 202);
  });

  app.get('/builds/:runId', async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    return c.json(run);
  });

  app.get('/builds/:runId/stream', (c) => {
    const runId = c.req.param('runId');
    const lastEventId = Number(c.req.header('Last-Event-ID') ?? '0');
    return streamSSE(c, async (stream) => {
      for (const event of await ctx.events.list(runId, lastEventId)) {
        await stream.writeSSE({ event: 'stream', id: String(event.seq), data: JSON.stringify(event) });
      }
      await new Promise<void>((resolve) => {
        const unsubscribe = ctx.events.subscribe(runId, (event) => {
          void stream.writeSSE({ event: 'stream', id: String(event.seq), data: JSON.stringify(event) });
          if (event.type === 'done') {
            unsubscribe();
            resolve();
          }
        });
        stream.onAbort(() => {
          unsubscribe();
          resolve();
        });
        setTimeout(() => {
          unsubscribe();
          resolve();
        }, 5 * 60_000);
      });
    });
  });

  app.post('/builds/:runId/abort', async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run?.sessionId) return c.json({ error: 'not_found', message: 'Run sin sesión activa' }, 404);
    await ctx.executor.abort(run.sessionId);
    run.phase = 'failed';
    await ctx.repo.saveRun(run);
    return c.json({ aborted: true });
  });

  app.post('/builds/:runId/certify', async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    const project = await ctx.repo.getProject(run.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    const raw = await c.req.json().catch(() => ({}));
    const body = CertifyRequestSchema.parse(raw);

    try {
      const gate: QualityGateResult = await ctx.hades.certify({
        conductorRunId: run.runId,
        projectPath: project.rootPath,
        missionId: body.missionId,
        threshold: body.threshold ?? ctx.config.quality.threshold,
      });
      await ctx.repo.saveGate(gate);
      return c.json(gate, 202);
    } catch (err) {
      return c.json(
        { error: 'HADES_UNAVAILABLE', message: err instanceof Error ? err.message : 'Hades no disponible' },
        503,
      );
    }
  });

  app.get('/builds/:runId/gate', async (c) => {
    const gate = await ctx.repo.getGate(c.req.param('runId'));
    if (!gate) return c.json({ error: 'not_found', message: 'Sin resultado de compuerta' }, 404);
    return c.json(gate);
  });

  /**
   * Compuerta interna de Epsilon (ADR-0018): ejecuta typecheck/test/build en el
   * aislamiento. Epsilon es autónomo; no depende de Hades.
   */
  app.post('/builds/:runId/verify', async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    const project = await ctx.repo.getProject(run.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    try {
      const gate = await ctx.gate.verify({
        runId: run.runId,
        projectPath: project.rootPath,
        workdir: run.isolation.worktreePath,
        threshold: ctx.config.quality.threshold,
      });
      await ctx.repo.saveGate(gate);
      return c.json(gate, 202);
    } catch (err) {
      return c.json(
        { error: 'VERIFICATION_FAILED', message: err instanceof Error ? err.message : 'Fallo de verificación' },
        500,
      );
    }
  });

  return app;
}
