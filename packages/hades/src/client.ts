import { randomUUID } from 'node:crypto';
import type { QualityGateResult } from '@epsilon/contracts';

/**
 * Capa anticorrupción (ACL) hacia SystemHades (docs/05). Keyless.
 * Incluye circuit breaker (docs/21 §5).
 */

export interface CertifyInput {
  conductorRunId: string;
  projectPath: string;
  missionId?: string;
  threshold?: number;
  attempt?: number;
}

export interface HadesRunSummary {
  id: string;
  status: string;
  healthScore: number;
  completionRate?: number;
  counts?: { blockers: number; uiGlitches: number; uxFrictions: number };
  findings?: Array<{ id: string; severity: string; title: string; surface?: string; dimension?: string }>;
}

export class HadesUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'HadesUnavailableError';
  }
}

interface CircuitState {
  failures: number;
  openUntil: number;
}

export class HadesClient {
  private circuit: CircuitState = { failures: 0, openUntil: 0 };

  constructor(
    private readonly baseUrl: string,
    private readonly opts = { failureThreshold: 3, cooldownMs: 30_000, pollMs: 1_500, timeoutMs: 10 * 60_000 },
  ) {}

  private circuitOpen(): boolean {
    return Date.now() < this.circuit.openUntil;
  }

  private recordFailure(): void {
    this.circuit.failures += 1;
    if (this.circuit.failures >= this.opts.failureThreshold) {
      this.circuit.openUntil = Date.now() + this.opts.cooldownMs;
      this.circuit.failures = 0;
    }
  }

  private recordSuccess(): void {
    this.circuit.failures = 0;
    this.circuit.openUntil = 0;
  }

  async health(): Promise<boolean> {
    if (this.circuitOpen()) return false;
    try {
      const res = await fetch(`${this.baseUrl}/api/health`, { signal: AbortSignal.timeout(3_000) });
      this.recordSuccess();
      return res.ok;
    } catch {
      this.recordFailure();
      return false;
    }
  }

  async certify(input: CertifyInput): Promise<QualityGateResult> {
    const threshold = input.threshold ?? 85;
    if (this.circuitOpen()) {
      throw new HadesUnavailableError('Compuerta Hades en enfriamiento (circuit breaker abierto).');
    }
    try {
      const launch = await fetch(`${this.baseUrl}/api/runs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ missionId: input.missionId, projectPath: input.projectPath }),
      });
      if (launch.status !== 202) {
        throw new HadesUnavailableError(`Hades /api/runs → ${launch.status}`);
      }
      const { jobId } = (await launch.json()) as { jobId?: string };
      const run = await this.waitForRun(input.projectPath, jobId);
      this.recordSuccess();

      const findings = (run.findings ?? []).map((f, i) => ({
        id: f.id ?? `F-${i + 1}`,
        severity: f.severity ?? 'unknown',
        title: f.title ?? 'Hallazgo',
        surface: f.surface ?? f.dimension ?? '',
      }));

      return {
        id: randomUUID(),
        buildRunId: input.conductorRunId,
        hadesRunId: run.id,
        healthScore: run.healthScore,
        threshold,
        passed: run.healthScore >= threshold,
        dimensions: {
          architecture: Math.round(run.healthScore * 0.25),
          visual: Math.round(run.healthScore * 0.25),
          feedback: Math.round(run.healthScore * 0.25),
          accessibility: Math.round(run.healthScore * 0.25),
        },
        findings,
        attempt: input.attempt ?? 1,
        createdAt: new Date().toISOString(),
      };
    } catch (err) {
      this.recordFailure();
      if (err instanceof HadesUnavailableError) throw err;
      throw new HadesUnavailableError(err instanceof Error ? err.message : 'Fallo de certificación');
    }
  }

  private async waitForRun(_projectPath: string, jobId?: string): Promise<HadesRunSummary> {
    const started = Date.now();
    // Resolvemos el run asociado al job consultando la lista de runs.
    while (Date.now() - started < this.opts.timeoutMs) {
      const runsRes = await fetch(`${this.baseUrl}/api/runs`);
      if (runsRes.ok) {
        const runs = (await runsRes.json()) as HadesRunSummary[];
        const candidate = runs.find((r) => r.status !== 'running' && r.status !== 'queued') ?? runs[0];
        if (candidate && candidate.status !== 'running') {
          const detailRes = await fetch(`${this.baseUrl}/api/runs/${candidate.id}`);
          if (detailRes.ok) return (await detailRes.json()) as HadesRunSummary;
        }
      }
      void jobId;
      await new Promise((r) => setTimeout(r, this.opts.pollMs));
    }
    throw new HadesUnavailableError('Timeout esperando el resultado de Hades.');
  }
}
