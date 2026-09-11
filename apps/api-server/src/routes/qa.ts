import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import { QaIntakeRequestSchema, type QaReport } from '@epsilon/contracts';
import type { AppContext } from '../context.js';

/**
 * QA entrante (ADR-0018). Hades deja de orquestar: produce su QA y lo envía aquí.
 * Epsilon lo guarda para revisión; el humano aprueba/rechaza y (a futuro) ejecuta.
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

  return app;
}
