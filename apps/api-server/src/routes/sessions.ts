import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import {
  ChatRequestSchema,
  CreateSessionRequestSchema,
  SaveSpecRequestSchema,
  type ChatMessage,
  type ChatSession,
  type TechnicalSpec,
} from '@epsilon/contracts';
import { specReadiness, transition } from '@epsilon/domain';
import type { AppContext } from '../context.js';
import { deterministicReply } from '../architect.js';

export function sessionRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/sessions', async (c) => c.json(await ctx.repo.listSessions(c.req.query('projectId'))));

  app.post('/sessions', zValidator('json', CreateSessionRequestSchema), async (c) => {
    const { projectId, agent, model } = c.req.valid('json');
    const project = await ctx.repo.getProject(projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);
    const now = new Date().toISOString();
    const session: ChatSession = {
      id: randomUUID(),
      projectId,
      phase: 'DISCOVERY',
      agent: agent ?? 'epsilon-architect',
      model,
      createdAt: now,
      updatedAt: now,
    };
    await ctx.repo.createSession(session);
    return c.json(session, 201);
  });

  app.get('/sessions/:id', async (c) => {
    const session = await ctx.repo.getSession(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);
    return c.json({ session, messages: await ctx.repo.listMessages(session.id) });
  });

  /** Turno del Arquitecto (Capa 1) con streaming SSE. Keyless. */
  app.post('/sessions/:id/chat', zValidator('json', ChatRequestSchema), async (c) => {
    const session = await ctx.repo.getSession(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);
    const project = await ctx.repo.getProject(session.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    const { message } = c.req.valid('json');
    const now = new Date().toISOString();
    const userMessage: ChatMessage = {
      id: randomUUID(),
      sessionId: session.id,
      role: 'user',
      content: message,
      phase: session.phase,
      specCandidate: false,
      createdAt: now,
    };
    await ctx.repo.addMessage(userMessage);

    const priorMessages = (await ctx.repo.listMessages(session.id))
      .filter((m) => m.id !== userMessage.id && m.role !== 'system')
      .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('architect' as const), content: m.content }));

    const binding = await ctx.repo.getRole('architect');
    const agent = binding?.agent ?? 'epsilon-architect';
    const model = binding?.modelId ? { providerId: binding.providerId, modelId: binding.modelId } : undefined;
    const opencodeSessionId = await ctx.repo.getOpencodeSession(session.id);

    return streamSSE(c, async (stream) => {
      let full = '';
      let usedFallback = false;
      try {
        for await (const chunk of ctx.architect.chatArchitectStream({
          projectPath: project.rootPath,
          message,
          agent,
          model,
          history: priorMessages,
          opencodeSessionId: opencodeSessionId ?? undefined,
        })) {
          if (chunk.opencodeSessionId) await ctx.repo.setOpencodeSession(session.id, chunk.opencodeSessionId);
          if (chunk.type === 'text') {
            full += chunk.text ?? '';
            await stream.writeSSE({ event: 'token', data: JSON.stringify({ text: chunk.text ?? '' }) });
          } else if (chunk.type === 'reasoning') {
            await stream.writeSSE({ event: 'reasoning', data: JSON.stringify({ text: chunk.text ?? '' }) });
          } else if (chunk.type === 'tool') {
            await stream.writeSSE({ event: 'tool', data: JSON.stringify({ tool: chunk.tool }) });
          } else if (chunk.type === 'step') {
            await stream.writeSSE({ event: 'step', data: JSON.stringify({ text: chunk.text ?? '' }) });
          } else if (chunk.type === 'error') {
            await stream.writeSSE({ event: 'trace_error', data: JSON.stringify({ text: chunk.text ?? '' }) });
          }
        }
      } catch (err) {
        usedFallback = true;
        full = deterministicReply(message).content;
        await stream.writeSSE({ event: 'token', data: JSON.stringify({ text: full }) });
        await stream.writeSSE({
          event: 'fallback',
          data: JSON.stringify({ reason: err instanceof Error ? err.message : 'OpenCode no disponible' }),
        });
      }

      const specCandidate = /```spec/i.test(full);
      const architectMessage: ChatMessage = {
        id: randomUUID(),
        sessionId: session.id,
        role: 'architect',
        content: full,
        phase: specCandidate && session.phase === 'DISCOVERY' ? 'SPEC_READY' : session.phase,
        specCandidate,
        createdAt: new Date().toISOString(),
      };
      await ctx.repo.addMessage(architectMessage);

      if (specCandidate && session.phase === 'DISCOVERY') {
        session.phase = transition('DISCOVERY', 'SPEC_READY');
      }
      session.updatedAt = new Date().toISOString();
      await ctx.repo.saveSession(session);

      await stream.writeSSE({
        event: 'done',
        data: JSON.stringify({ userMessage, architectMessage, phase: session.phase, usedFallback }),
      });
    });
  });

  app.post('/sessions/:id/spec', async (c) => {
    const session = await ctx.repo.getSession(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);

    // Cuerpo opcional: si viene una spec, se usa; si no, se deriva del último mensaje del arquitecto.
    const raw = await c.req.json().catch(() => null);
    const parsed = raw && typeof raw === 'object' && 'title' in raw ? SaveSpecRequestSchema.safeParse(raw) : null;
    if (parsed && !parsed.success) {
      return c.json({ error: 'invalid_request', issues: parsed.error.issues }, 400);
    }

    const messages = await ctx.repo.listMessages(session.id);
    const lastArchitect = [...messages].reverse().find((m) => m.role === 'architect');
    const body = parsed?.success ? parsed.data : null;

    const spec: TechnicalSpec = {
      id: randomUUID(),
      sessionId: session.id,
      projectId: session.projectId,
      title: body?.title ?? 'Especificación',
      problem: body?.problem ?? lastArchitect?.content ?? '',
      acceptanceCriteria:
        body?.acceptanceCriteria ?? [
          { id: 'ac1', statement: 'El flujo principal produce un entregable verificable.', verifiableBy: 'hades' },
        ],
      dataContracts: body?.dataContracts ?? [],
      edgeCases: body?.edgeCases ?? [],
      outOfScope: body?.outOfScope ?? [],
      openQuestions: body?.openQuestions ?? [],
      rawMarkdown: body?.rawMarkdown ?? lastArchitect?.content ?? '',
      createdAt: new Date().toISOString(),
    };
    const readiness = specReadiness({ acceptanceCriteria: spec.acceptanceCriteria, openQuestions: spec.openQuestions });
    if (!readiness.ready) return c.json({ error: 'spec_not_ready', message: readiness.reasons.join(' ') }, 422);
    await ctx.repo.saveSpec(spec);
    return c.json(spec, 201);
  });

  return app;
}
