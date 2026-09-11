import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { CreateProjectRequestSchema, type Project } from '@epsilon/contracts';
import type { AppContext } from '../context.js';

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
      // package.json ilegible
    }
  }
  return { isGitRepo, stack };
}

export function projectRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/projects', async (c) => c.json(await ctx.repo.listProjects()));

  app.get('/projects/:id', async (c) => {
    const project = await ctx.repo.getProject(c.req.param('id'));
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);
    return c.json(project);
  });

  app.post('/projects', zValidator('json', CreateProjectRequestSchema), async (c) => {
    const { name, rootPath } = c.req.valid('json');
    const resolved = path.resolve(rootPath);
    if (!existsSync(resolved) || !statSync(resolved).isDirectory()) {
      return c.json({ error: 'invalid_path', message: `La ruta no existe: ${resolved}` }, 422);
    }

    // Registro idempotente: si la ruta ya existe, se devuelve el proyecto.
    const existing = (await ctx.repo.listProjects()).find((p) => p.rootPath === resolved);
    if (existing) return c.json(existing, 200);

    const { isGitRepo, stack } = detectStack(resolved);
    const now = new Date().toISOString();
    const project: Project = {
      id: randomUUID(),
      name,
      rootPath: resolved,
      isGitRepo,
      detectedStack: stack,
      createdAt: now,
      updatedAt: now,
    };
    await ctx.repo.createProject(project);
    return c.json(project, 201);
  });

  return app;
}
