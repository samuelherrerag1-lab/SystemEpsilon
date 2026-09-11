import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { AgentRoleSchema, SetRoleRequestSchema } from '@epsilon/contracts';
import type { AppContext } from '../context.js';
import { store } from '../store.js';

export function modelRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/models', async (c) => {
    try {
      const catalog = await ctx.models.listModels();
      return c.json(catalog);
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

  app.get('/roles', (c) => c.json([...store.roles.values()]));

  app.put('/roles/:role', zValidator('json', SetRoleRequestSchema), (c) => {
    const role = AgentRoleSchema.safeParse(c.req.param('role'));
    if (!role.success) return c.json({ error: 'invalid_role', message: 'Rol inválido' }, 400);
    const { providerId, modelId, agent } = c.req.valid('json');
    const binding = { role: role.data, providerId, modelId, agent };
    store.roles.set(role.data, binding);
    return c.json({ ...binding, appliesTo: 'next-turn' });
  });

  return app;
}
