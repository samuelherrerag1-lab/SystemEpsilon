import { describe, expect, it } from 'vitest';
import { canTransition, specReadiness, transition } from './state-machine.js';

describe('state machine', () => {
  it('permite DISCOVERY → SPEC_READY', () => {
    expect(canTransition('DISCOVERY', 'SPEC_READY')).toBe(true);
  });
  it('permite SPEC_READY → EXECUTION', () => {
    expect(canTransition('SPEC_READY', 'EXECUTION')).toBe(true);
  });
  it('prohíbe DISCOVERY → EXECUTION', () => {
    expect(canTransition('DISCOVERY', 'EXECUTION')).toBe(false);
    expect(() => transition('DISCOVERY', 'EXECUTION')).toThrow();
  });
});

describe('specReadiness', () => {
  it('marca lista una spec con criterios y sin preguntas', () => {
    const res = specReadiness({
      acceptanceCriteria: [{ id: 'ac1', statement: 'exporta PDF', verifiableBy: 'hades' }],
      openQuestions: [],
    });
    expect(res.ready).toBe(true);
  });
  it('no está lista si hay preguntas abiertas', () => {
    const res = specReadiness({
      acceptanceCriteria: [{ id: 'ac1', statement: 'exporta PDF', verifiableBy: 'build' }],
      openQuestions: ['¿formato?'],
    });
    expect(res.ready).toBe(false);
  });
  it('no está lista sin criterios de aceptación', () => {
    const res = specReadiness({ acceptanceCriteria: [], openQuestions: [] });
    expect(res.ready).toBe(false);
  });
});
