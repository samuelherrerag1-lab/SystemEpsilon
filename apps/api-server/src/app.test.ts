import { describe, expect, it } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApp } from './app.js';
import { createTestContext } from './test-context.js';

const app = (): ReturnType<typeof createApp> => createApp(createTestContext());
const json = (body: unknown): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

async function newProject(a: ReturnType<typeof createApp>): Promise<{ id: string }> {
  const dir = mkdtempSync(path.join(tmpdir(), 'epsilon-'));
  return (await (await a.request('/api/projects', json({ name: 'demo', rootPath: dir }))).json()) as { id: string };
}
async function newSession(a: ReturnType<typeof createApp>, projectId: string): Promise<{ id: string }> {
  return (await (await a.request('/api/sessions', json({ projectId }))).json()) as { id: string };
}

describe('epsilon-api (integración, persistencia en memoria)', () => {
  it('health responde ok y expone el header de storage', async () => {
    const res = await app().request('/api/health');
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Epsilon-Storage')).toBe('memory');
    expect(((await res.json()) as { status: string }).status).toBe('ok');
  });

  it('meta reporta keyless y persistencia', async () => {
    const body = (await (await app().request('/api/meta')).json()) as { keyless: boolean; persistence: string };
    expect(body.keyless).toBe(true);
    expect(body.persistence).toBe('memory');
  });

  it('alta de proyecto es idempotente', async () => {
    const a = app();
    const dir = mkdtempSync(path.join(tmpdir(), 'epsilon-'));
    const r1 = await a.request('/api/projects', json({ name: 'demo', rootPath: dir }));
    const r2 = await a.request('/api/projects', json({ name: 'demo', rootPath: dir }));
    expect(r1.status).toBe(201);
    expect(r2.status).toBe(200);
    expect(((await r1.json()) as { id: string }).id).toBe(((await r2.json()) as { id: string }).id);
  });

  it('chat del arquitecto emite reasoning/tool/token/done con spec', async () => {
    const a = app();
    const project = await newProject(a);
    const session = await newSession(a, project.id);
    const res = await a.request(`/api/sessions/${session.id}/chat`, json({ message: 'hola' }));
    const text = await res.text();
    expect(text).toContain('event: reasoning');
    expect(text).toContain('event: tool');
    expect(text).toContain('event: token');
    expect(text).toContain('event: done');
    expect(text).toContain('"specCandidate":true');
    const detail = (await (await a.request(`/api/sessions/${session.id}`)).json()) as { messages: unknown[] };
    expect(detail.messages.length).toBe(2);
  });

  it('flujo QA entrante: intake + aprobar', async () => {
    const a = app();
    const intake = await a.request('/api/qa/intake', json({ source: 'hades', healthScore: 62, findings: [{ id: 'F-1', severity: 'blocker', title: 'x' }] }));
    expect(intake.status).toBe(201);
    const report = (await intake.json()) as { id: string; status: string };
    expect(report.status).toBe('pending_review');
    const apr = await a.request(`/api/qa/reports/${report.id}/approve`, { method: 'POST' });
    expect(apr.status).toBe(200);
    expect(((await apr.json()) as { status: string }).status).toBe('approved');
  });

  it('plan: se genera, se normaliza el DAG y se aprueba', async () => {
    const a = app();
    const project = await newProject(a);
    const session = await newSession(a, project.id);
    const spec = (await (
      await a.request(`/api/sessions/${session.id}/spec`, json({
        title: 'T',
        problem: 'P',
        acceptanceCriteria: [{ id: 'ac1', statement: 's', verifiableBy: 'test' }],
        rawMarkdown: '# T',
      }))
    ).json()) as { id: string };

    const planRes = await a.request('/api/plans', json({ specId: spec.id }));
    expect(planRes.status).toBe(201);
    const { plan } = (await planRes.json()) as { plan: { id: string; steps: Array<{ dependsOn: string[] }> } };
    expect(plan.steps[1]!.dependsOn).toEqual(['step-1']);

    const apr = await a.request(`/api/plans/${plan.id}/approve`, { method: 'POST' });
    expect(apr.status).toBe(200);
    expect(((await apr.json()) as { approvedByUser: boolean }).approvedByUser).toBe(true);
  });

  it('vault graph responde con contrato válido', async () => {
    const a = app();
    const project = await newProject(a);
    const body = (await (await a.request(`/api/vault/graph?projectId=${project.id}`)).json()) as { nodes: unknown[]; edges: unknown[]; generatedAt: string };
    expect(Array.isArray(body.nodes)).toBe(true);
    expect(typeof body.generatedAt).toBe('string');
  });
});
