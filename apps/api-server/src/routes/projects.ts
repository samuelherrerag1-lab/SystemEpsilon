import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { CreateProjectRequestSchema } from '@epsilon/contracts';
import type { AppContext } from '../context.js';
import { store } from '../store.js';

function detectStack(rootPath: string): { isGitRepo: boolean; stack: string[] } {
  const isGitRepo = existsSync(path.join(rootPath, '.git'));
  const stack: string[] = [];
  const pkgPath = path.join(rootPath, 'package.json');
  if (existsSync(pkgPath)) {
    stack.push('node');
    try {
      const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as {
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      const deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
      if (deps.react) stack.push('react');
      if (deps.vite) stack.push('vite');
      if (deps.next) stack.push('next');
      if (deps.hono) stack.push('hono');
    } catch {
      // package.json ilegible; se ignora el detalle
    }
  }
  return { isGitRepo, stack };
}

export function projectRoutes(_ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/projects', (c) => c.json([...store.projects.values()]));

  app.get('/projects/:id', (c) => {
    const project = store.projects.get(c.req.param('id'));
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);
    return c.json(project);
  });

  app.post(
    '/projects',
    zValidator('json', CreateProjectRequestSchema),
    (c) => {
      const { name, rootPath } = c.req.valid('json');
      const resolved = path.resolve(rootPath);
      if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
        return c.json({ error: 'invalid_path', message: `La ruta no existe: ${resolved}` }, 422);
      }
      const { isGitRepo, stack } = detectStack(resolved);
      const project = store.createProject(name, resolved, isGitRepo, stack);
      return c.json(project, 201);
    },
  );

  return app;
}
