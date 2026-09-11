export type ErrorCode =
  | 'INVALID_REQUEST'
  | 'OPENCODE_UNAVAILABLE'
  | 'OPENCODE_BINARY_MISSING'
  | 'PLAN_NOT_APPROVED'
  | 'PLAN_VALIDATION_FAILED'
  | 'ISOLATION_FAILED'
  | 'HADES_UNAVAILABLE'
  | 'GATE_NOT_PASSED'
  | 'GATE_STALLED'
  | 'MODEL_NOT_FOUND'
  | 'PROVIDER_NOT_CONNECTED'
  | 'PERMISSION_DENIED'
  | 'AGENT_LOOP'
  | 'TIMEOUT'
  | 'INTERNAL';

export class EpsilonError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly issues?: unknown[],
  ) {
    super(message);
    this.name = 'EpsilonError';
  }
}

export function isEpsilonError(value: unknown): value is EpsilonError {
  return value instanceof EpsilonError;
}
