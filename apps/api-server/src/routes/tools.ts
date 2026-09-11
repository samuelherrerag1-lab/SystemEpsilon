import { Hono } from 'hono';
import type { AppContext } from '../context.js';

interface ToolEntry {
  id: string;
  label: string;
  kind: 'mcp' | 'plugin' | 'builtin';
  keyless: boolean;
  purpose: string;
}

const CATALOG: ToolEntry[] = [
  { id: 'context7', label: 'Context7', kind: 'mcp', keyless: true, purpose: 'Documentación viva de librerías' },
  { id: 'playwright', label: 'Playwright MCP', kind: 'mcp', keyless: true, purpose: 'QA de navegador (self-QA)' },
  { id: 'filesystem', label: 'Filesystem MCP', kind: 'mcp', keyless: true, purpose: 'Lectura/escritura acotada a rutas' },
  { id: 'memory', label: 'Memory MCP', kind: 'mcp', keyless: true, purpose: 'Grafo de memoria local entre sesiones' },
  { id: 'codebase-memory', label: 'codebase-memory-mcp', kind: 'mcp', keyless: true, purpose: 'Grafo de código (Tree-sitter)' },
  { id: 'github', label: 'GitHub MCP', kind: 'mcp', keyless: false, purpose: 'Repos, PRs e issues' },
  { id: 'vault-index', label: 'Indexador de código interno', kind: 'builtin', keyless: true, purpose: 'Símbolos del proyecto en el Vault' },
];

async function reachable(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

export function toolRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/tools', async (c) => {
    const npm = await reachable('https://registry.npmjs.org/@upstash%2Fcontext7-mcp');
    return c.json({
      mcpEnabled: ctx.config.opencode.enableMcp,
      runtimeConfig: ctx.config.opencode.runtimeConfig,
      connectivity: { npm },
      catalog: CATALOG,
    });
  });

  return app;
}
