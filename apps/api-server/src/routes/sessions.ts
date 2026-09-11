import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { randomUUID } from 'node:crypto';
import {
  ChatRequestSchema,
  CreateSessionRequestSchema,
  type TechnicalSpec,
} from '@epsilon/contracts';
import { specReadiness, transition } from '@epsilon/domain';
import type { AppContext } from '../context.js';
import { store } from '../store.js';

/**
 * Capa 1 (Arquitecto). F1 usa un entrevistador determinista; F2 lo cablea al
 * agente `epsilon-architect` de OpenCode (keyless) vía el servidor.
 */
function architectReply(message: string): { content: string; specCandidate: boolean } {
  const wantsSpec = /\b(spec|especificación|listo|genera el plan)\b/i.test(message);
  if (wantsSpec) {
    return {
      specCandidate: true,
      content: [
        'Especificación propuesta:',
        '```spec',
        `# ${message.slice(0, 60)}`,
        '## Problema',
        message,
        '## Criterios de aceptación',
        '- El flujo principal debe completarse y producir un entregable verificable.',
        '## Edge cases',
        '- Entradas vacías o inválidas.',
        '## Fuera de alcance',
        '- (por definir)',
        '```',
        '',
        'Revisa y solicita el plan cuando esté listo.',
      ].join('\n'),
    };
  }
  return {
    specCandidate: false,
    content:
      'Para aterrizar el requerimiento: ¿qué criterio de aceptación verificable define "terminado"? ' +
      '¿Requiere persistencia? ¿Cuáles son los edge cases críticos?',
  };
}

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

  app.post('/sessions/:id/chat', zValidator('json', ChatRequestSchema), (c) => {
    const session = store.sessions.get(c.req.param('id'));
    if (!session) return c.json({ error: 'not_found', message: 'Sesión no encontrada' }, 404);
    const { message } = c.req.valid('json');

    const userMessage = store.addMessage(session.id, 'user', message);
    const reply = architectReply(message);
    const architectMessage = store.addMessage(session.id, 'architect', reply.content, reply.specCandidate);

    if (reply.specCandidate && session.phase === 'DISCOVERY') {
      session.phase = transition('DISCOVERY', 'SPEC_READY');
    }
    session.updatedAt = store.now();

    return c.json({ userMessage, architectMessage, phase: session.phase });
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
    void ctx;
    return c.json(spec, 201);
  });

  return app;
}
