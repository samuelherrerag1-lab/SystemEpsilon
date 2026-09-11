import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { ExecutionPlanSchema, QaIntakeRequestSchema, StreamEventSchema } from './schemas.js';

describe('contratos Zod', () => {
  it('QaIntakeRequest aplica defaults (source/findings/summary)', () => {
    const parsed = QaIntakeRequestSchema.parse({ healthScore: 60 });
    expect(parsed.source).toBe('hades');
    expect(parsed.findings).toEqual([]);
    expect(parsed.summary).toBe('');
  });

  it('QaIntakeRequest rechaza score fuera de rango', () => {
    expect(QaIntakeRequestSchema.safeParse({ healthScore: 200 }).success).toBe(false);
  });

  it('ExecutionPlan exige al menos un paso', () => {
    const base = { id: randomUUID(), specId: randomUUID(), projectId: randomUUID(), summary: 's', generatedBy: 'x', generatedAt: new Date().toISOString() };
    expect(ExecutionPlanSchema.safeParse({ ...base, steps: [] }).success).toBe(false);
    expect(ExecutionPlanSchema.safeParse({ ...base, steps: [{ id: 's1', title: 'a', description: '', filesToTouch: [], dependsOn: [] }] }).success).toBe(true);
  });

  it('StreamEvent valida el tipo', () => {
    expect(StreamEventSchema.safeParse({ runId: 'r', seq: 0, type: 'token', at: '' }).success).toBe(false);
    expect(StreamEventSchema.safeParse({ runId: 'r', seq: 0, type: 'text', at: '' }).success).toBe(true);
  });
});
