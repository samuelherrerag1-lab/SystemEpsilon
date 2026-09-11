import type { ArchitectPhase, TechnicalSpec } from '@epsilon/contracts';

/**
 * Máquina de estados del Arquitecto (dominio puro).
 * DISCOVERY → SPEC_READY → EXECUTION
 */

const ALLOWED: Record<ArchitectPhase, ArchitectPhase[]> = {
  DISCOVERY: ['SPEC_READY'],
  SPEC_READY: ['EXECUTION', 'DISCOVERY'],
  EXECUTION: [],
};

export function canTransition(from: ArchitectPhase, to: ArchitectPhase): boolean {
  return ALLOWED[from].includes(to);
}

export function transition(from: ArchitectPhase, to: ArchitectPhase): ArchitectPhase {
  if (!canTransition(from, to)) {
    throw new Error(`Transición de fase inválida: ${from} → ${to}`);
  }
  return to;
}

export interface SpecReadinessInput {
  acceptanceCriteria: TechnicalSpec['acceptanceCriteria'];
  openQuestions: string[];
}

export interface SpecReadiness {
  ready: boolean;
  reasons: string[];
}

/** Una spec madura tiene ≥1 criterio verificable y sin preguntas abiertas. */
export function specReadiness(input: SpecReadinessInput): SpecReadiness {
  const reasons: string[] = [];
  if (input.acceptanceCriteria.length < 1) {
    reasons.push('Se requiere al menos un criterio de aceptación verificable.');
  }
  const nonVerifiable = input.acceptanceCriteria.filter((c) => !c.statement.trim());
  if (nonVerifiable.length > 0) {
    reasons.push('Hay criterios de aceptación vacíos.');
  }
  if (input.openQuestions.length > 0) {
    reasons.push(`Hay ${input.openQuestions.length} pregunta(s) abierta(s) sin resolver.`);
  }
  return { ready: reasons.length === 0, reasons };
}
