import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { serve } from '@hono/node-server';
import { AgentRoleSchema } from '@epsilon/contracts';
import { isEpsilonError } from '@epsilon/domain';
import { createContext, type AppContext } from './context.js';
import { metaRoutes } from './routes/meta.js';
import { projectRoutes } from './routes/projects.js';
import { sessionRoutes } from './routes/sessions.js';
import { planRoutes } from './routes/plans.js';
import { buildRoutes } from './routes/builds.js';
import { modelRoutes } from './routes/models.js';
import { qaRoutes } from './routes/qa.js';
import { vaultRoutes } from './routes/vault.js';
import { toolRoutes } from './routes/tools.js';

async function seedRoles(ctx: AppContext): Promise<void> {
  for (const role of AgentRoleSchema.options) {
    const existing = await ctx.repo.getRole(role);
    if (!existing) {
      await ctx.repo.setRole({ role, providerId: 'opencode', modelId: '', agent: `epsilon-${role}` });
    }
  }
}

async function main(): Promise<void> {
  const ctx = await createContext();
  await seedRoles(ctx);

  const app = new Hono();
  app.use('*', cors({ origin: `http://localhost:${ctx.config.dashboardPort}` }));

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

  const server = serve({ fetch: app.fetch, port: ctx.config.port, hostname: '127.0.0.1' }, (info) => {
    console.log(`[epsilon-api] escuchando en http://127.0.0.1:${info.port}`);
    console.log(`[epsilon-api] transporte=${ctx.transport} · persistencia=${ctx.persistence} · keyless=sí`);
  });

  const shutdown = async (): Promise<void> => {
    server.close();
    await ctx.close().catch(() => undefined);
  };
  process.on('SIGINT', () => void shutdown().then(() => process.exit(0)));
  process.on('SIGTERM', () => void shutdown().then(() => process.exit(0)));
}

main().catch((err) => {
  console.error('[epsilon-api] fallo al arrancar:', err);
  process.exitCode = 1;
});
