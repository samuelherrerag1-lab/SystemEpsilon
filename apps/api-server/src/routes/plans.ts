import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import {
  GeneratePlanRequestSchema,
  UpdatePlanRequestSchema,
  type ExecutionPlan,
  type PlanStep,
} from '@epsilon/contracts';
import { assertPlanApprovable, normalizePlanSteps } from '@epsilon/domain';
import type { AppContext } from '../context.js';
import { resolveModel } from '../usecases/model-resolver.js';

function buildPlanPrompt(specTitle: string, specBody: string, rootPath: string): string {
  return [
    'Planifica la implementación en el repositorio.',
    `Proyecto: ${rootPath}`,
    `Especificación: ${specTitle}`,
    specBody,
    '',
    'Responde SOLO con el plan estructurado (summary, risks, steps[]).',
    'Cada paso declara title, description, filesToTouch (rutas relativas) y dependsOn.',
  ].join('\n');
}

export function planRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.post('/plans', zValidator('json', GeneratePlanRequestSchema), async (c) => {
    const { specId, model } = c.req.valid('json');
    const spec = await ctx.repo.getSpec(specId);
    if (!spec) return c.json({ error: 'not_found', message: 'Spec no encontrada' }, 404);
    const project = await ctx.repo.getProject(spec.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    try {
      const bound = await resolveModel(ctx, 'planner');
      const modelRef = model ? { providerId: bound?.providerId ?? 'opencode', modelId: model } : bound;
      const result = await ctx.planner.generatePlan({
        specPrompt: buildPlanPrompt(spec.title, spec.problem, project.rootPath),
        projectPath: project.rootPath,
        agent: 'epsilon-planner',
        model: modelRef,
      });

      const steps: PlanStep[] = normalizePlanSteps(
        result.draft.steps.map((s) => ({
          title: s.title,
          description: s.description,
          filesToTouch: s.filesToTouch,
          dependsOn: s.dependsOn,
        })),
      );

      const plan: ExecutionPlan = {
        id: randomUUID(),
        specId: spec.id,
        projectId: project.id,
        summary: result.draft.summary,
        risks: result.draft.risks,
        steps,
        rawMarkdown: result.draft.rawMarkdown,
        generatedBy: 'opencode',
        editedByUser: false,
        approvedByUser: false,
        generatedAt: new Date().toISOString(),
      };
      const validation = assertPlanApprovable(steps);
      await ctx.repo.savePlan(plan);
      return c.json({ plan, validation }, 201);
    } catch (err) {
      return c.json(
        { error: 'PLAN_VALIDATION_FAILED', message: err instanceof Error ? err.message : 'Fallo al generar el plan' },
        422,
      );
    }
  });

  app.get('/plans/:id', async (c) => {
    const plan = await ctx.repo.getPlan(c.req.param('id'));
    if (!plan) return c.json({ error: 'not_found', message: 'Plan no encontrado' }, 404);
    return c.json(plan);
  });

  app.put('/plans/:id', zValidator('json', UpdatePlanRequestSchema), async (c) => {
    const plan = await ctx.repo.getPlan(c.req.param('id'));
    if (!plan) return c.json({ error: 'not_found', message: 'Plan no encontrado' }, 404);
    const body = c.req.valid('json');
    if (body.summary) plan.summary = body.summary;
    if (body.risks) plan.risks = body.risks;
    if (body.steps) plan.steps = body.steps;
    plan.editedByUser = true;
    await ctx.repo.savePlan(plan);
    return c.json(plan);
  });

  app.post('/plans/:id/approve', async (c) => {
    const plan = await ctx.repo.getPlan(c.req.param('id'));
    if (!plan) return c.json({ error: 'not_found', message: 'Plan no encontrado' }, 404);
    const validation = assertPlanApprovable(plan.steps);
    if (!validation.approvable) {
      return c.json({ error: 'PLAN_VALIDATION_FAILED', message: validation.reasons.join(' ') }, 422);
    }
    plan.approvedByUser = true;
    await ctx.repo.savePlan(plan);
    return c.json(plan);
  });

  return app;
}
