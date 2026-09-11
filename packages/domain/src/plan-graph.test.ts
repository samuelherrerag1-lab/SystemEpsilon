import { describe, expect, it } from 'vitest';
import {
  PlanGraphError,
  fileConflicts,
  topologicalOrder,
  wavefront,
  assertPlanApprovable,
  type GraphStep,
} from './plan-graph.js';

const step = (id: string, dependsOn: string[] = [], filesToTouch: string[] = []): GraphStep => ({
  id,
  dependsOn,
  filesToTouch,
});

describe('topologicalOrder', () => {
  it('ordena una cadena', () => {
    const order = topologicalOrder([step('c', ['b']), step('a'), step('b', ['a'])]);
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('b'));
    expect(order.indexOf('b')).toBeLessThan(order.indexOf('c'));
  });

  it('detecta ciclos', () => {
    expect(() => topologicalOrder([step('a', ['b']), step('b', ['a'])])).toThrow(PlanGraphError);
  });

  it('detecta dependencias inexistentes', () => {
    expect(() => topologicalOrder([step('a', ['ghost'])])).toThrow(/no existe/);
  });

  it('rechaza planes vacíos', () => {
    expect(() => topologicalOrder([])).toThrow(/no tiene pasos/);
  });
});

describe('fileConflicts', () => {
  it('detecta solapamiento', () => {
    expect(fileConflicts(step('a', [], ['src/x.ts']), step('b', [], ['src/x.ts']))).toBe(true);
  });
  it('no marca conflicto cuando son disjuntos', () => {
    expect(fileConflicts(step('a', [], ['src/x.ts']), step('b', [], ['src/y.ts']))).toBe(false);
  });
});

describe('wavefront', () => {
  it('paraleliza pasos independientes y separa los que comparten archivo', () => {
    const waves = wavefront([
      step('a', [], ['src/a.ts']),
      step('b', [], ['src/b.ts']),
      step('c', [], ['src/a.ts']), // comparte archivo con a
    ]);
    // a y b pueden ir juntos; c no puede ir con a
    expect(waves.length).toBeGreaterThanOrEqual(2);
    const flat = waves.flat();
    expect(flat.sort()).toEqual(['a', 'b', 'c']);
  });
});

describe('assertPlanApprovable', () => {
  it('aprueba un plan acíclico', () => {
    const res = assertPlanApprovable([step('a'), step('b', ['a'])]);
    expect(res.approvable).toBe(true);
  });
  it('rechaza un plan cíclico', () => {
    const res = assertPlanApprovable([step('a', ['b']), step('b', ['a'])]);
    expect(res.approvable).toBe(false);
    expect(res.reasons.length).toBeGreaterThan(0);
  });
});
