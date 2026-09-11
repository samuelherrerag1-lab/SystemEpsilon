import { Hono } from 'hono';
import { CONTRACTS_VERSION } from '@epsilon/contracts';
import type { AppContext } from '../context.js';

export function metaRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/health', (c) => c.json({ status: 'ok', service: 'epsilon-api', at: new Date().toISOString() }));

  app.get('/meta', async (c) => {
    const hadesHealthy = await ctx.hades.health().catch(() => false);
    return c.json({
      contractsVersion: CONTRACTS_VERSION,
      keyless: true,
      transport: ctx.transport,
      persistence: ctx.persistence,
      opencode: { transport: ctx.transport, url: ctx.config.opencode.serverUrl },
      hades: { url: ctx.config.hades.url, healthy: hadesHealthy },
      quality: ctx.config.quality,
    });
  });

  return app;
}
