import { execFile } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import type { QualityGateResult } from '@epsilon/contracts';

const exec = promisify(execFile);

export interface VerifyInput {
  runId: string;
  projectPath: string;
  workdir?: string;
  threshold?: number;
}

/**
 * Puerto de verificación de calidad. Epsilon es dueño de la construcción,
 * por lo que su compuerta por defecto es interna (sin Hades). ADR-0018.
 */
export interface QualityGatePort {
  verify(input: VerifyInput): Promise<QualityGateResult>;
}

function detectPackageManager(dir: string): string {
  if (existsSync(path.join(dir, 'pnpm-lock.yaml'))) return 'pnpm';
  if (existsSync(path.join(dir, 'yarn.lock'))) return 'yarn';
  return 'npm';
}

const CANDIDATE_SCRIPTS = ['typecheck', 'test', 'build'] as const;

/**
 * Compuerta interna: ejecuta los scripts de verificación del proyecto
 * (typecheck/test/build) dentro del aislamiento. Devuelve un QualityGateResult.
 * Keyless y offline.
 */
export class InternalVerificationGate implements QualityGatePort {
  constructor(private readonly opts = { timeoutMs: 10 * 60_000 }) {}

  async verify(input: VerifyInput): Promise<QualityGateResult> {
    const dir = input.workdir ?? input.projectPath;
    const threshold = input.threshold ?? 85;
    const pkgPath = path.join(dir, 'package.json');

    let scripts: Record<string, string> = {};
    if (existsSync(pkgPath)) {
      try {
        scripts = (JSON.parse(readFileSync(pkgPath, 'utf8')) as { scripts?: Record<string, string> }).scripts ?? {};
      } catch {
        scripts = {};
      }
    }

    const available = CANDIDATE_SCRIPTS.filter((s) => typeof scripts[s] === 'string');
    const pm = detectPackageManager(dir);
    const findings: QualityGateResult['findings'] = [];
    let passed = 0;

    for (const script of available) {
      try {
        await exec(pm, ['run', script], {
          cwd: dir,
          timeout: this.opts.timeoutMs,
          windowsHide: true,
          shell: true,
          maxBuffer: 10 * 1024 * 1024,
        });
        passed += 1;
      } catch {
        findings.push({
          id: `verify-${script}`,
          severity: 'blocker',
          title: `El script "${script}" falló`,
          surface: dir,
        });
      }
    }

    if (available.length === 0) {
      findings.push({
        id: 'verify-none',
        severity: 'high',
        title: 'No hay scripts de verificación (typecheck/test/build) en el proyecto',
        surface: dir,
      });
    }

    const score = available.length > 0 ? Math.round((passed / available.length) * 100) : 0;

    return {
      id: randomUUID(),
      buildRunId: input.runId,
      hadesRunId: 'internal',
      healthScore: score,
      threshold,
      passed: score >= threshold,
      dimensions: { architecture: score, visual: score, feedback: score, accessibility: score },
      findings,
      attempt: 1,
      createdAt: new Date().toISOString(),
    };
  }
}
