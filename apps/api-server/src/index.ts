import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { AgentRoleSchema } from '@epsilon/contracts';
import { isEpsilonError } from '@epsilon/domain';
import { createContext } from './context.js';
import { metaRoutes } from './routes/meta.js';
import { projectRoutes } from './routes/projects.js';
import { sessionRoutes } from './routes/sessions.js';
import { planRoutes } from './routes/plans.js';
import { buildRoutes } from './routes/builds.js';
import { modelRoutes } from './routes/models.js';
import { store } from './store.js';

function seedRoles(): void {
  for (const role of AgentRoleSchema.options) {
    if (!store.roles.has(role)) {
      store.roles.set(role, {
        role,
        providerId: 'opencode',
        modelId: '',
        agent: `epsilon-${role}`,
      });
    }
  }
}

async function main(): Promise<void> {
  const ctx = await createContext();
  seedRoles();

  const app = new Hono();
  app.use('*', cors({ origin: `http://localhost:${ctx.config.dashboardPort}` }));

  const api = new Hono();
  api.route('/', metaRoutes(ctx));
  api.route('/', projectRoutes(ctx));
  api.route('/', sessionRoutes(ctx));
  api.route('/', planRoutes(ctx));
  api.route('/', buildRoutes(ctx));
  api.route('/', modelRoutes(ctx));
  app.route('/api', api);

  app.onError((err, c) => {
    const status = isEpsilonError(err) ? 422 : 500;
    return c.json(
      { error: isEpsilonError(err) ? err.code : 'INTERNAL', message: err.message },
      status,
    );
  });

  serve({ fetch: app.fetch, port: ctx.config.port, hostname: '127.0.0.1' }, (info) => {
    console.log(`[epsilon-api] escuchando en http://127.0.0.1:${info.port}`);
    console.log(`[epsilon-api] transporte OpenCode: ${ctx.transport} · keyless: sí`);
  });
}

main().catch((err) => {
  console.error('[epsilon-api] fallo al arrancar:', err);
  process.exitCode = 1;
});
