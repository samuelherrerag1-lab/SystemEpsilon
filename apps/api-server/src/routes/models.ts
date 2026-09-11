import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { AgentRoleSchema, SetRoleRequestSchema } from '@epsilon/contracts';
import type { AppContext } from '../context.js';

export function modelRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/models', async (c) => {
    try {
      return c.json(await ctx.models.listModels());
    } catch (err) {
      return c.json(
        { error: 'OPENCODE_UNAVAILABLE', message: err instanceof Error ? err.message : 'OpenCode no disponible' },
        503,
      );
    }
  });

  app.post('/models/refresh', async (c) => {
    try {
      const [catalog, agents] = await Promise.all([ctx.models.listModels(), ctx.models.listAgents()]);
      return c.json({ catalog, agents });
    } catch (err) {
      return c.json(
        { error: 'OPENCODE_UNAVAILABLE', message: err instanceof Error ? err.message : 'OpenCode no disponible' },
        503,
      );
    }
  });

  app.get('/agents', async (c) => {
    try {
      return c.json(await ctx.models.listAgents());
    } catch (err) {
      return c.json(
        { error: 'OPENCODE_UNAVAILABLE', message: err instanceof Error ? err.message : 'OpenCode no disponible' },
        503,
      );
    }
  });

  app.get('/roles', async (c) => c.json(await ctx.repo.listRoles()));

  app.put('/roles/:role', zValidator('json', SetRoleRequestSchema), async (c) => {
    const role = AgentRoleSchema.safeParse(c.req.param('role'));
    if (!role.success) return c.json({ error: 'invalid_role', message: 'Rol inválido' }, 400);
    const { providerId, modelId, agent } = c.req.valid('json');
    const binding = await ctx.repo.setRole({ role: role.data, providerId, modelId, agent });
    return c.json({ ...binding, appliesTo: 'next-turn' });
  });

  return app;
}
