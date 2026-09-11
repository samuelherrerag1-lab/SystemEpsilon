import type { AgentRun, Project } from '@epsilon/contracts';
import type { BuildResult } from '@epsilon/opencode';
import type { AppContext } from '../context.js';

export interface RunAgentBuildOptions {
  /** Workdir existente (para heal se reutiliza el worktree del run original). */
  workdir?: string;
  model?: string;
  /** Run id bajo el cual se emiten los eventos de stream (por defecto, el del run). */
  eventRunId?: string;
}

export interface RunAgentBuildOutput {
  result: BuildResult | null;
  workdir: string;
  failed: boolean;
}

/**
 * Ejecuta un build de agente (build o heal) con aislamiento y streaming.
 * No emite el evento `done`: lo controla el orquestador (para no cerrar el stream
 * antes de terminar un bucle de corrección).
 */
export async function runAgentBuild(
  ctx: AppContext,
  run: AgentRun,
  project: Project,
  prompt: string,
  opts: RunAgentBuildOptions = {},
): Promise<RunAgentBuildOutput> {
  let workdir = opts.workdir ?? project.rootPath;
  const eventRunId = opts.eventRunId ?? run.runId;

  try {
    if (!opts.workdir) {
      const prepared = await ctx.isolator.prepare(project.rootPath, run.runId);
      workdir = prepared.workdir;
      run.isolation = prepared.info;
    }
    run.phase = 'running';
    await ctx.repo.saveRun(run);
    void ctx.events.append({
      runId: eventRunId,
      type: 'phase',
      at: new Date().toISOString(),
      text: `${run.kind} ${run.runId.slice(0, 8)} en curso`,
    });

    const result = await ctx.executor.executeBuild(
      {
        planPrompt: prompt,
        workdir,
        runId: run.runId,
        agent: run.agent,
        model: opts.model ? { providerId: ctx.config.architect.providerId, modelId: opts.model } : undefined,
      },
      (event) => {
        if (event.type !== 'done') void ctx.events.append({ ...event, runId: eventRunId });
      },
    );

    run.modifiedFiles = result.modifiedFiles;
    run.sessionId = result.sessionId;
    run.phase = 'completed';
    return { result, workdir, failed: false };
  } catch (err) {
    run.phase = 'failed';
    void ctx.events.append({
      runId: eventRunId,
      type: 'error',
      at: new Date().toISOString(),
      text: err instanceof Error ? err.message : 'Fallo de build',
    });
    return { result: null, workdir, failed: true };
  } finally {
    run.finishedAt = new Date().toISOString();
    await ctx.repo.saveRun(run);
  }
}
