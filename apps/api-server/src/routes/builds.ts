import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import {
  BrowserQaRequestSchema,
  CertifyRequestSchema,
  ExecuteBuildRequestSchema,
  VerifyRequestSchema,
  type AgentRun,
  type QualityGateResult,
} from '@epsilon/contracts';
import type { AppContext } from '../context.js';
import type { ModelRef } from '@epsilon/opencode';
import { runAgentBuild } from '../usecases/build-exec.js';
import { runHealLoop } from '../usecases/heal-loop.js';
import { resolveModel } from '../usecases/model-resolver.js';
import { runBrowserQa } from '../usecases/browser-qa.js';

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

async function startBuild(ctx: AppContext, run: AgentRun, model?: ModelRef): Promise<void> {
  const project = await ctx.repo.getProject(run.projectId);
  if (!project) return;
  const plan = run.planId ? await ctx.repo.getPlan(run.planId) : null;
  const prompt = buildPrompt(plan?.summary ?? '', plan?.steps ?? []);

  const outcome = await runAgentBuild(ctx, run, project, prompt, { model });
  if (outcome.failed) {
    void ctx.events.append({ runId: run.runId, type: 'error', at: new Date().toISOString(), text: 'build falló' });
  }
  void ctx.events.append({ runId: run.runId, type: 'done', at: new Date().toISOString() });
}

export function buildRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.post('/builds', zValidator('json', ExecuteBuildRequestSchema), async (c) => {
    const { planId, model: modelOverride } = c.req.valid('json');
    const plan = await ctx.repo.getPlan(planId);
    if (!plan) return c.json({ error: 'not_found', message: 'Plan no encontrado' }, 404);
    if (!plan.approvedByUser) {
      return c.json({ error: 'PLAN_NOT_APPROVED', message: 'El plan debe aprobarse antes del build.' }, 422);
    }
    const bound = await resolveModel(ctx, 'builder');
    const model: ModelRef | undefined = modelOverride
      ? { providerId: bound?.providerId ?? 'opencode', modelId: modelOverride }
      : bound;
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
    void startBuild(ctx, run, model);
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
        }, 10 * 60_000);
      });
    });
  });

  async function cancelRun(runIdParam: string): Promise<{ ok: boolean }> {
    const run = await ctx.repo.getRun(runIdParam);
    if (!run) return { ok: false };
    await ctx.executor.abort(run.sessionId ?? run.runId);
    run.phase = 'failed';
    run.finishedAt = new Date().toISOString();
    await ctx.repo.saveRun(run);
    const project = await ctx.repo.getProject(run.projectId);
    if (project) await ctx.isolator.cleanup(project.rootPath, run.isolation, false).catch(() => undefined);
    void ctx.events.append({ runId: run.runId, type: 'done', at: new Date().toISOString(), text: 'cancelado' });
    return { ok: true };
  }

  app.post('/builds/:runId/abort', async (c) => {
    const result = await cancelRun(c.req.param('runId'));
    if (!result.ok) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    return c.json({ aborted: true });
  });

  app.post('/builds/:runId/cancel', async (c) => {
    const result = await cancelRun(c.req.param('runId'));
    if (!result.ok) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    return c.json({ cancelled: true });
  });

  /** Compuerta interna (ADR-0018). Opcionalmente dispara el bucle de auto-corrección. */
  app.post('/builds/:runId/verify', zValidator('json', VerifyRequestSchema.optional()), async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    if (run.phase !== 'completed') {
      return c.json(
        { error: 'BUILD_NOT_COMPLETED', message: `No se puede verificar un build en estado "${run.phase}".` },
        409,
      );
    }
    const project = await ctx.repo.getProject(run.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    const body = c.req.valid('json') ?? {};
    const threshold = body.threshold ?? ctx.config.quality.threshold;

    try {
      const gate = await ctx.gate.verify({
        runId: run.runId,
        projectPath: project.rootPath,
        workdir: run.isolation.worktreePath,
        threshold,
      });
      await ctx.repo.saveGate(gate);

      if (body.autoCorrect && !gate.passed) {
        void runHealLoop(ctx, run.runId, { threshold, maxAttempts: body.maxAttempts, model: await resolveModel(ctx, 'builder') });
      }
      return c.json(gate, 202);
    } catch (err) {
      return c.json(
        { error: 'VERIFICATION_FAILED', message: err instanceof Error ? err.message : 'Fallo de verificación' },
        500,
      );
    }
  });

  /** Dispara el bucle de auto-corrección interno explícitamente. */
  app.post('/builds/:runId/autoheal', zValidator('json', VerifyRequestSchema.optional()), async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    const body = c.req.valid('json') ?? {};
    void runHealLoop(ctx, run.runId, {
      threshold: body.threshold,
      maxAttempts: body.maxAttempts,
      model: await resolveModel(ctx, 'builder'),
    });
    return c.json({ status: 'healing', runId: run.runId, streamUrl: `/api/builds/${run.runId}/stream` }, 202);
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

  /** Self-QA de navegador (Playwright si está; fallback HTTP). */
  app.post('/builds/:runId/browser-qa', zValidator('json', BrowserQaRequestSchema), async (c) => {
    const run = await ctx.repo.getRun(c.req.param('runId'));
    if (!run) return c.json({ error: 'not_found', message: 'Run no encontrado' }, 404);
    const { url, threshold } = c.req.valid('json');
    const gate = await runBrowserQa({ runId: run.runId, url, threshold: threshold ?? ctx.config.quality.threshold });
    await ctx.repo.saveGate(gate);
    return c.json(gate, 202);
  });

  return app;
}
