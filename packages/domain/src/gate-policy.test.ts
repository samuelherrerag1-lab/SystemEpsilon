import { describe, expect, it } from 'vitest';
import { decideGate } from './gate-policy.js';

const base = { threshold: 85, maxAttempts: 3 };

describe('decideGate', () => {
  it('aprueba cuando el score alcanza el umbral', () => {
    expect(decideGate({ result: { healthScore: 90, ...base }, attempt: 1, maxAttempts: 3 }).decision).toBe('approve');
  });
  it('reintenta cuando mejora y quedan intentos', () => {
    const out = decideGate({
      result: { healthScore: 70, ...base },
      attempt: 1,
      maxAttempts: 3,
      previousScore: 60,
    });
    expect(out.decision).toBe('retry');
  });
  it('se detiene por estancamiento', () => {
    const out = decideGate({
      result: { healthScore: 70, ...base },
      attempt: 2,
      maxAttempts: 3,
      previousScore: 70,
    });
    expect(out.decision).toBe('stop');
  });
  it('se detiene al agotar intentos', () => {
    const out = decideGate({ result: { healthScore: 70, ...base }, attempt: 3, maxAttempts: 3 });
    expect(out.decision).toBe('stop');
  });
});
