import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import { QaIntakeRequestSchema, type AgentRun, type Project, type QaReport } from '@epsilon/contracts';
import type { AppContext } from '../context.js';
import { runAgentBuild } from '../usecases/build-exec.js';
import { resolveModel } from '../usecases/model-resolver.js';

function qaCorrectionPrompt(report: QaReport): string {
  const issues = report.findings
    .map((f) => `- [${f.severity}] ${f.title}${f.surface ? ` (${f.surface})` : ''}`)
    .join('\n');
  return [
    'Corrige los siguientes hallazgos de QA en este proyecto.',
    'Mantén el alcance mínimo y no rompas otras partes.',
    `Score QA: ${report.healthScore}/${report.threshold}.`,
    'Hallazgos:',
    issues || '- (sin detalle)',
  ].join('\n');
}

async function runQaCorrection(ctx: AppContext, run: AgentRun, project: Project, report: QaReport): Promise<void> {
  const model = await resolveModel(ctx, 'builder');
  await runAgentBuild(ctx, run, project, qaCorrectionPrompt(report), { model });
  void ctx.events.append({ runId: run.runId, type: 'done', at: new Date().toISOString() });
}

/**
 * QA entrante (ADR-0018). Hades envía su QA; Epsilon lo revisa, aprueba y ejecuta.
 */
export function qaRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.post('/qa/intake', zValidator('json', QaIntakeRequestSchema), async (c) => {
    const body = c.req.valid('json');
    let projectId = body.projectId;
    if (!projectId && body.projectRootPath) {
      const projects = await ctx.repo.listProjects();
      projectId = projects.find((p) => p.rootPath === body.projectRootPath)?.id;
    }
    const now = new Date().toISOString();
    const report: QaReport = {
      id: randomUUID(),
      projectId,
      source: body.source,
      sourceRunId: body.sourceRunId,
      healthScore: body.healthScore,
      threshold: body.threshold ?? ctx.config.quality.threshold,
      dimensions: body.dimensions ?? { architecture: 0, visual: 0, feedback: 0, accessibility: 0 },
      findings: body.findings,
      summary: body.summary,
      status: 'pending_review',
      createdAt: now,
      updatedAt: now,
    };
    await ctx.repo.saveQaReport(report);
    return c.json(report, 201);
  });

  app.get('/qa/reports', async (c) => {
    const projectId = c.req.query('projectId');
    return c.json(await ctx.repo.listQaReports(projectId));
  });

  app.get('/qa/reports/:id', async (c) => {
    const report = await ctx.repo.getQaReport(c.req.param('id'));
    if (!report) return c.json({ error: 'not_found', message: 'Reporte de QA no encontrado' }, 404);
    return c.json(report);
  });

  app.post('/qa/reports/:id/approve', async (c) => {
    const report = await ctx.repo.getQaReport(c.req.param('id'));
    if (!report) return c.json({ error: 'not_found', message: 'Reporte de QA no encontrado' }, 404);
    report.status = 'approved';
    report.updatedAt = new Date().toISOString();
    await ctx.repo.updateQaReport(report);
    return c.json(report);
  });

  app.post('/qa/reports/:id/reject', async (c) => {
    const report = await ctx.repo.getQaReport(c.req.param('id'));
    if (!report) return c.json({ error: 'not_found', message: 'Reporte de QA no encontrado' }, 404);
    report.status = 'rejected';
    report.updatedAt = new Date().toISOString();
    await ctx.repo.updateQaReport(report);
    return c.json(report);
  });

  /** Ejecuta la corrección desde Epsilon sobre un QA aprobado. */
  app.post('/qa/reports/:id/execute', async (c) => {
    const report = await ctx.repo.getQaReport(c.req.param('id'));
    if (!report) return c.json({ error: 'not_found', message: 'Reporte de QA no encontrado' }, 404);
    if (report.status !== 'approved') {
      return c.json({ error: 'report_not_approved', message: 'El reporte debe aprobarse antes de ejecutar.' }, 422);
    }
    if (!report.projectId) {
      return c.json({ error: 'no_project', message: 'El reporte no tiene proyecto asociado.' }, 422);
    }
    const project = await ctx.repo.getProject(report.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    const runId = randomUUID();
    const run: AgentRun = {
      runId,
      kind: 'heal',
      projectId: report.projectId,
      agent: 'epsilon-builder',
      phase: 'queued',
      isolation: { strategy: 'snapshot' },
      modifiedFiles: [],
      startedAt: new Date().toISOString(),
    };
    await ctx.repo.saveRun(run);

    report.status = 'executed';
    report.updatedAt = new Date().toISOString();
    await ctx.repo.updateQaReport(report);

    void runQaCorrection(ctx, run, project, report);
    return c.json({ runId, status: 'executing', streamUrl: `/api/builds/${runId}/stream` }, 202);
  });

  return app;
}
