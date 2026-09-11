import { serve } from '@hono/node-server';
import { AgentRoleSchema } from '@epsilon/contracts';
import { createContext, type AppContext } from './context.js';
import { createApp } from './app.js';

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
  const app = createApp(ctx);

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
