import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { isEpsilonError } from '@epsilon/domain';
import type { AppContext } from './context.js';
import { metaRoutes } from './routes/meta.js';
import { projectRoutes } from './routes/projects.js';
import { sessionRoutes } from './routes/sessions.js';
import { planRoutes } from './routes/plans.js';
import { buildRoutes } from './routes/builds.js';
import { modelRoutes } from './routes/models.js';
import { qaRoutes } from './routes/qa.js';
import { vaultRoutes } from './routes/vault.js';
import { toolRoutes } from './routes/tools.js';

/** Compone la app Hono a partir de un contexto (inyectable en tests). */
export function createApp(ctx: AppContext): Hono {
  const app = new Hono();
  app.use('*', cors({ origin: `http://localhost:${ctx.config.dashboardPort}` }));
  app.use('*', async (c, next) => {
    await next();
    c.header('X-Epsilon-Storage', ctx.persistence);
  });

  const api = new Hono();
  api.route('/', metaRoutes(ctx));
  api.route('/', projectRoutes(ctx));
  api.route('/', sessionRoutes(ctx));
  api.route('/', planRoutes(ctx));
  api.route('/', buildRoutes(ctx));
  api.route('/', modelRoutes(ctx));
  api.route('/', qaRoutes(ctx));
  api.route('/', vaultRoutes(ctx));
  api.route('/', toolRoutes(ctx));
  app.route('/api', api);

  app.onError((err, c) => {
    const status = isEpsilonError(err) ? 422 : 500;
    return c.json({ error: isEpsilonError(err) ? err.code : 'INTERNAL', message: err.message }, status);
  });

  return app;
}
