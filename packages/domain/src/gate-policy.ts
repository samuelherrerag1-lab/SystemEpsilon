import type { QualityGateResult } from '@epsilon/contracts';

export type GateDecision = 'approve' | 'retry' | 'stop';

export interface GatePolicyInput {
  result: Pick<QualityGateResult, 'healthScore' | 'threshold'>;
  attempt: number;
  maxAttempts: number;
  previousScore?: number;
}

export interface GatePolicyOutput {
  decision: GateDecision;
  reason: string;
}

/**
 * Política de la compuerta (dominio puro).
 * - Aprobado si score >= umbral.
 * - Reintenta si quedan intentos y el score mejora.
 * - Se detiene si se agotan intentos o si el score se estancó.
 */
export function decideGate(input: GatePolicyInput): GatePolicyOutput {
  if (input.result.healthScore >= input.result.threshold) {
    return { decision: 'approve', reason: `Score ${input.result.healthScore} ≥ umbral ${input.result.threshold}.` };
  }
  const stalled =
    input.previousScore !== undefined && input.result.healthScore <= input.previousScore;
  if (stalled) {
    return {
      decision: 'stop',
      reason: `Score estancado (${input.previousScore} → ${input.result.healthScore}); se detiene el bucle.`,
    };
  }
  if (input.attempt >= input.maxAttempts) {
    return {
      decision: 'stop',
      reason: `Se agotaron los ${input.maxAttempts} intentos con score ${input.result.healthScore}.`,
    };
  }
  return {
    decision: 'retry',
    reason: `Score ${input.result.healthScore} < umbral ${input.result.threshold}; se reintenta (intento ${input.attempt + 1}).`,
  };
}
