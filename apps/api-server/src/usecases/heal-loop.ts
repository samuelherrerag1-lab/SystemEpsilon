import { randomUUID } from 'node:crypto';
import type { AgentRun, QualityGateResult } from '@epsilon/contracts';
import { decideGate } from '@epsilon/domain';
import type { ModelRef } from '@epsilon/opencode';
import type { AppContext } from '../context.js';
import { runAgentBuild } from './build-exec.js';

function correctionPrompt(baseSummary: string, gate: QualityGateResult): string {
  const issues = gate.findings.map((f) => `- [${f.severity}] ${f.title} (${f.surface})`).join('\n');
  return [
    'La verificación del build falló. Corrige los problemas para que typecheck/test/build pasen.',
    'Mantén el alcance mínimo y no rompas otras partes del proyecto.',
    baseSummary ? `Objetivo original: ${baseSummary}` : '',
    `Score actual: ${gate.healthScore}/${gate.threshold}.`,
    'Hallazgos:',
    issues || '- (sin detalle; revisa los scripts que fallaron)',
  ]
    .filter(Boolean)
    .join('\n');
}

export interface HealLoopResult {
  gate: QualityGateResult;
  attempts: number;
  decision: string;
}

async function getOrVerify(
  ctx: AppContext,
  runId: string,
  projectPath: string,
  workdir: string,
  threshold: number,
): Promise<QualityGateResult> {
  const existing = await ctx.repo.getGate(runId);
  if (existing) return existing;
  const gate = await ctx.gate.verify({ runId, projectPath, workdir, threshold });
  await ctx.repo.saveGate(gate);
  return gate;
}

/**
 * Bucle de auto-corrección interno (F6, sin Hades): verifica; si falla y la política
 * lo permite, ejecuta un build de corrección con OpenCode y re-verifica.
 * Reutiliza el worktree del run original para corregir el estado ya construido.
 */
export async function runHealLoop(
  ctx: AppContext,
  originRunId: string,
  opts: { maxAttempts?: number; threshold?: number; model?: ModelRef } = {},
): Promise<HealLoopResult> {
  const maxAttempts = opts.maxAttempts ?? ctx.config.quality.maxAttempts;
  const threshold = opts.threshold ?? ctx.config.quality.threshold;

  const origin = await ctx.repo.getRun(originRunId);
  if (!origin) throw new Error('run_not_found');
  const project = await ctx.repo.getProject(origin.projectId);
  if (!project) throw new Error('project_not_found');

  const workdir = origin.isolation.worktreePath ?? project.rootPath;
  const plan = origin.planId ? await ctx.repo.getPlan(origin.planId) : null;
  const summary = plan?.summary ?? '';

  let gate = await getOrVerify(ctx, origin.runId, project.rootPath, workdir, threshold);
  await ctx.events.append({
    runId: origin.runId,
    type: 'phase',
    at: new Date().toISOString(),
    text: `verify ${gate.healthScore}/${threshold}`,
  });

  let attempt = 1;
  let previousScore: number | undefined;

  for (;;) {
    const decision = decideGate({ result: gate, attempt, maxAttempts, previousScore });
    if (decision.decision !== 'retry') {
      await ctx.events.append({
        runId: origin.runId,
        type: 'done',
        at: new Date().toISOString(),
        text: decision.reason,
      });
      return { gate, attempts: attempt, decision: decision.reason };
    }

    previousScore = gate.healthScore;
    attempt += 1;
    await ctx.events.append({
      runId: origin.runId,
      type: 'phase',
      at: new Date().toISOString(),
      text: `auto-corrección intento ${attempt}`,
    });

    const healRun: AgentRun = {
      runId: randomUUID(),
      kind: 'heal',
      projectId: origin.projectId,
      planId: origin.planId,
      agent: 'epsilon-builder',
      phase: 'queued',
      isolation: { strategy: origin.isolation.strategy, worktreePath: workdir, snapshotPath: origin.isolation.snapshotPath },
      modifiedFiles: [],
      startedAt: new Date().toISOString(),
    };
    await ctx.repo.saveRun(healRun);

    await runAgentBuild(ctx, healRun, project, correctionPrompt(summary, gate), {
      workdir,
      model: opts.model,
      eventRunId: origin.runId,
    });

    gate = await ctx.gate.verify({ runId: healRun.runId, projectPath: project.rootPath, workdir, threshold });
    gate.buildRunId = origin.runId;
    gate.attempt = attempt;
    await ctx.repo.saveGate(gate);
    await ctx.events.append({
      runId: origin.runId,
      type: 'phase',
      at: new Date().toISOString(),
      text: `re-verify ${gate.healthScore}/${threshold}`,
    });
  }
}
