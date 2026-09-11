import { describe, expect, it } from 'vitest';
import { parsePlan } from './plan-parser.js';

describe('parsePlan (cadena de fallback)', () => {
  it('parsea un bloque JSON delimitado', () => {
    const raw = 'texto previo\n```json\n{"summary":"s","steps":[{"title":"a","description":"","filesToTouch":[],"dependsOn":[]}]}\n```';
    const draft = parsePlan(raw);
    expect(draft.summary).toBe('s');
    expect(draft.steps[0]!.title).toBe('a');
  });

  it('repara JSON con comas finales (jsonrepair)', () => {
    const draft = parsePlan('{"summary":"s","steps":[{"title":"a","description":"","filesToTouch":[],},],}');
    expect(draft.summary).toBe('s');
    expect(draft.steps.length).toBe(1);
  });

  it('reconstruye desde markdown heurístico', () => {
    const draft = parsePlan('# Paso A `src/a.ts`\n## Paso B `src/b.ts`');
    expect(draft.steps.length).toBeGreaterThanOrEqual(2);
    expect(draft.steps[0]!.filesToTouch).toContain('src/a.ts');
  });

  it('lanza PLAN_VALIDATION_FAILED si no hay plan', () => {
    expect(() => parsePlan('sin estructura alguna')).toThrow(/PLAN_VALIDATION_FAILED/);
  });
});
