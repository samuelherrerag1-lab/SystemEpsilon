import { Hono } from 'hono';
import type { VaultEdge, VaultGraph, VaultNode } from '@epsilon/contracts';
import type { AppContext } from '../context.js';

/**
 * Vault / Graphiti (docs/22). Construye un grafo de conocimiento a partir de las
 * entidades de Epsilon: proyecto → spec → plan → pasos → archivos → runs → QA.
 */
export function vaultRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/vault/graph', async (c) => {
    const projectId = c.req.query('projectId');
    const nodes: VaultNode[] = [];
    const edges: VaultEdge[] = [];
    const seen = new Set<string>();

    const add = (node: VaultNode): void => {
      if (seen.has(node.id)) return;
      seen.add(node.id);
      nodes.push(node);
    };
    const link = (from: string, to: string, label: string): void => {
      if (!seen.has(from) || !seen.has(to)) return;
      const id = `${from}=>${to}`;
      if (!edges.some((e) => e.id === id)) edges.push({ id, from, to, label });
    };

    const projects = (await ctx.repo.listProjects()).filter((p) => !projectId || p.id === projectId);
    const [specs, plans, runs, qaReports] = await Promise.all([
      ctx.repo.listSpecs(projectId),
      ctx.repo.listPlans(projectId),
      ctx.repo.listRuns(projectId),
      ctx.repo.listQaReports(projectId),
    ]);

    for (const project of projects) {
      add({
        id: `project:${project.id}`,
        type: 'project',
        label: project.name,
        subtitle: project.rootPath,
        tags: ['project', ...project.detectedStack],
        meta: { rootPath: project.rootPath, isGitRepo: project.isGitRepo },
      });
    }

    for (const spec of specs) {
      if (!projectId) {
        // asegura el nodo de proyecto aunque no se haya solicitado
      }
      const sessionId = `session:${spec.sessionId}`;
      add({ id: sessionId, type: 'session', label: 'Sesión', subtitle: spec.sessionId.slice(0, 8), tags: ['session'], meta: {} });
      add({
        id: `spec:${spec.id}`,
        type: 'spec',
        label: spec.title,
        subtitle: `${spec.acceptanceCriteria.length} criterios`,
        tags: ['spec', ...(spec.openQuestions.length ? ['open-questions'] : [])],
        meta: { problem: spec.problem, criteria: spec.acceptanceCriteria.map((a) => a.statement) },
      });
      link(`project:${spec.projectId}`, sessionId, 'tiene');
      link(sessionId, `spec:${spec.id}`, 'produce');
      link(`project:${spec.projectId}`, `spec:${spec.id}`, 'contiene');
    }

    for (const plan of plans) {
      add({
        id: `plan:${plan.id}`,
        type: 'plan',
        label: plan.summary.slice(0, 60),
        subtitle: `${plan.steps.length} pasos · ${plan.approvedByUser ? 'aprobado' : 'pendiente'}`,
        tags: ['plan', plan.approvedByUser ? 'approved' : 'pending', ...(plan.editedByUser ? ['edited'] : [])],
        meta: { summary: plan.summary, risks: plan.risks, generatedBy: plan.generatedBy },
      });
      link(`spec:${plan.specId}`, `plan:${plan.id}`, 'planifica');
      for (const step of plan.steps) {
        const stepId = `step:${plan.id}:${step.id}`;
        add({
          id: stepId,
          type: 'step',
          label: step.title,
          subtitle: step.done ? 'hecho' : 'pendiente',
          tags: ['step', step.done ? 'done' : 'todo'],
          meta: { description: step.description, dependencies: step.dependsOn },
        });
        link(`plan:${plan.id}`, stepId, 'paso');
        for (const file of step.filesToTouch) {
          const fileId = `file:${plan.projectId}:${file}`;
          add({ id: fileId, type: 'file', label: file, subtitle: 'archivo', tags: ['file'], meta: {} });
          link(stepId, fileId, 'toca');
        }
      }
    }

    for (const run of runs) {
      add({
        id: `run:${run.runId}`,
        type: 'run',
        label: `${run.kind} ${run.runId.slice(0, 8)}`,
        subtitle: run.phase,
        tags: ['run', run.kind, run.phase],
        meta: { agent: run.agent, model: run.model, modifiedFiles: run.modifiedFiles },
      });
      link(`project:${run.projectId}`, `run:${run.runId}`, 'ejecuta');
      if (run.planId) link(`plan:${run.planId}`, `run:${run.runId}`, 'ejecuta');
      for (const file of run.modifiedFiles) {
        const fileId = `file:${run.projectId}:${file}`;
        add({ id: fileId, type: 'file', label: file, subtitle: 'archivo', tags: ['file'], meta: {} });
        link(`run:${run.runId}`, fileId, 'modifica');
      }
      const gate = await ctx.repo.getGate(run.runId);
      if (gate) {
        add({
          id: `gate:${gate.id}`,
          type: 'gate',
          label: `QA ${gate.healthScore}/${gate.threshold}`,
          subtitle: gate.passed ? 'aprobado' : 'no aprobado',
          tags: ['gate', gate.passed ? 'passed' : 'failed', gate.hadesRunId],
          meta: { dimensions: gate.dimensions, findings: gate.findings },
        });
        link(`run:${run.runId}`, `gate:${gate.id}`, 'verifica');
      }
    }

    for (const report of qaReports) {
      add({
        id: `qa:${report.id}`,
        type: 'qa',
        label: `QA ${report.source} ${report.healthScore}`,
        subtitle: report.status,
        tags: ['qa', report.source, report.status],
        meta: { summary: report.summary, findings: report.findings },
      });
      if (report.projectId) link(`project:${report.projectId}`, `qa:${report.id}`, 'recibe QA');
    }

    const graph: VaultGraph = { nodes, edges, generatedAt: new Date().toISOString() };
    return c.json(graph);
  });

  return app;
}
