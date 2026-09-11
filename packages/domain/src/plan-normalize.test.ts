import { describe, expect, it } from 'vitest';
import { normalizePlanSteps } from './plan-normalize.js';
import { assertPlanApprovable } from './plan-graph.js';

describe('normalizePlanSteps', () => {
  it('remapea dependsOn por título/slug a ids step-N y descarta desconocidos', () => {
    const steps = normalizePlanSteps([
      { title: 'Corregir workspace', description: '', filesToTouch: [], dependsOn: [] },
      { title: 'Módulo de gastos', description: '', filesToTouch: [], dependsOn: ['Corregir workspace'] },
      { title: 'CLI', description: '', filesToTouch: [], dependsOn: ['modulo-de-gastos', 'no-existe'] },
    ]);
    expect(steps[1]!.dependsOn).toEqual(['step-1']);
    expect(steps[2]!.dependsOn).toEqual(['step-2']);
    expect(assertPlanApprovable(steps).approvable).toBe(true);
  });

  it('no genera autodependencias', () => {
    const steps = normalizePlanSteps([{ title: 'A', description: '', filesToTouch: [], dependsOn: ['A'] }]);
    expect(steps[0]!.dependsOn).toEqual([]);
  });
});
