import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import {
  ChatRequestSchema,
  CreateSessionRequestSchema,
  type TechnicalSpec,
} from '@epsilon/contracts';
import { specReadiness, transition } from '@epsilon/domain';
import type { AppContext } from '../context.js';
import { deterministicReply } from '../architect.js';
import { store } from '../store.js';

export function sessionRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.post('/sessions', zValidator('json', CreateSessionRequestSchema), (c) => {
    const { projectId, agent, model } = c.req.valid('json');
    if (!store.projects.has(projectId)) {
      return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);
    }
    const session = store.createSession(projectId, agent ?? 'epsilon-architect', model);
    return c.json(session, 201);
  });

  app.get('/sessions/:id', (c) => {
    const session = store.sessions.get(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);
    return c.json({ session, messages: store.messages.get(session.id) ?? [] });
  });

  /**
   * Turno del Arquitecto (Capa 1) con streaming SSE.
   * Usa el agente `epsilon-architect` vía OpenCode (keyless). Si OpenCode no está
   * disponible, cae al entrevistador determinista y lo declara (Ley 8).
   */
  app.post('/sessions/:id/chat', zValidator('json', ChatRequestSchema), (c) => {
    const session = store.sessions.get(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);
    const project = store.projects.get(session.projectId);
    if (!project) return c.json({ error: 'not_found', message: 'Proyecto no encontrado' }, 404);

    const { message } = c.req.valid('json');
    const userMessage = store.addMessage(session.id, 'user', message);

    const priorMessages = (store.messages.get(session.id) ?? [])
      .filter((m) => m.id !== userMessage.id && m.role !== 'system')
      .map((m) => ({ role: m.role === 'user' ? ('user' as const) : ('architect' as const), content: m.content }));

    const binding = store.roles.get('architect');
    const agent = binding?.agent ?? 'epsilon-architect';
    const model = binding?.modelId
      ? { providerId: binding.providerId, modelId: binding.modelId }
      : undefined;
    const opencodeSessionId = store.opencodeSessions.get(session.id);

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
          opencodeSessionId,
        })) {
          if (chunk.opencodeSessionId) store.opencodeSessions.set(session.id, chunk.opencodeSessionId);
          full += chunk.text;
          await stream.writeSSE({ event: 'token', data: JSON.stringify({ text: chunk.text }) });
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
      const architectMessage = store.addMessage(session.id, 'architect', full, specCandidate);
      if (specCandidate && session.phase === 'DISCOVERY') {
        session.phase = transition('DISCOVERY', 'SPEC_READY');
      }
      session.updatedAt = store.now();

      await stream.writeSSE({
        event: 'done',
        data: JSON.stringify({ userMessage, architectMessage, phase: session.phase, usedFallback }),
      });
    });
  });

  app.post('/sessions/:id/spec', (c) => {
    const session = store.sessions.get(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);
    const lastArchitect = [...(store.messages.get(session.id) ?? [])].reverse().find((m) => m.role === 'architect');
    const spec: TechnicalSpec = {
      id: randomUUID(),
      sessionId: session.id,
      projectId: session.projectId,
      title: 'Especificación',
      problem: lastArchitect?.content ?? '',
      acceptanceCriteria: [{ id: 'ac1', statement: 'El flujo principal produce un entregable verificable.', verifiableBy: 'hades' }],
      dataContracts: [],
      edgeCases: [],
      outOfScope: [],
      openQuestions: [],
      rawMarkdown: lastArchitect?.content ?? '',
      createdAt: store.now(),
    };
    const readiness = specReadiness({ acceptanceCriteria: spec.acceptanceCriteria, openQuestions: spec.openQuestions });
    if (!readiness.ready) {
      return c.json({ error: 'spec_not_ready', message: readiness.reasons.join(' ') }, 422);
    }
    store.saveSpec(spec);
    return c.json(spec, 201);
  });

  return app;
}
