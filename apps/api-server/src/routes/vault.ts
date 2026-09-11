import { Hono } from 'hono';
import type {
  VaultCommunity,
  VaultEdge,
  VaultGraph,
  VaultNode,
  VaultSearchResult,
  VaultTimelineEntry,
} from '@epsilon/contracts';
import type { AppContext } from '../context.js';
import { cosine, embedText } from '../usecases/embedding.js';
import { indexCode } from '../usecases/code-indexer.js';

/**
 * Vault / Graphiti (docs/22). Grafo de conocimiento temporal derivado de las
 * entidades de Epsilon: proyecto → sesión → episodios → spec → plan → pasos →
 * archivos → runs → gate/QA. Incluye búsqueda, timeline y comunidades.
 */
async function buildGraph(ctx: AppContext, projectId?: string, includeCode = false): Promise<VaultGraph> {
  const nodes: VaultNode[] = [];
  const edges: VaultEdge[] = [];
  const seen = new Set<string>();

  const add = (node: VaultNode): void => {
    if (seen.has(node.id)) return;
    seen.add(node.id);
    nodes.push(node);
  };
  const link = (from: string, to: string, label: string, at?: string): void => {
    if (!seen.has(from) || !seen.has(to)) return;
    const id = `${from}=>${to}`;
    if (!edges.some((e) => e.id === id)) edges.push({ id, from, to, label, at });
  };

  const projects = (await ctx.repo.listProjects()).filter((p) => !projectId || p.id === projectId);
  const [sessions, specs, plans, runs, qaReports] = await Promise.all([
    ctx.repo.listSessions(projectId),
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
      at: project.createdAt,
      meta: { rootPath: project.rootPath, isGitRepo: project.isGitRepo },
    });
  }

  // Episodios: mensajes de chat (unidades temporales de conocimiento, estilo Graphiti).
  for (const session of sessions) {
    const sessionId = `session:${session.id}`;
    add({
      id: sessionId,
      type: 'session',
      label: `Sesión ${session.id.slice(0, 8)}`,
      subtitle: `${session.phase} · ${session.agent}`,
      tags: ['session', session.phase],
      at: session.createdAt,
      meta: { agent: session.agent, model: session.model },
    });
    link(`project:${session.projectId}`, sessionId, 'tiene', session.createdAt);
    const messages = (await ctx.repo.listMessages(session.id)).slice(-20);
    for (const message of messages) {
      const episodeId = `episode:${message.id}`;
      add({
        id: episodeId,
        type: 'episode',
        label: message.content.replace(/\s+/g, ' ').slice(0, 60) || '(vacío)',
        subtitle: message.role === 'user' ? 'Usuario' : 'Arquitecto',
        tags: ['episode', message.role, session.phase],
        at: message.createdAt,
        meta: { role: message.role, content: message.content },
      });
      link(sessionId, episodeId, message.role === 'user' ? 'dice' : 'responde', message.createdAt);
    }
  }

  for (const spec of specs) {
    add({
      id: `spec:${spec.id}`,
      type: 'spec',
      label: spec.title,
      subtitle: `${spec.acceptanceCriteria.length} criterios`,
      tags: ['spec', ...(spec.openQuestions.length ? ['open-questions'] : [])],
      at: spec.createdAt,
      meta: { problem: spec.problem, criteria: spec.acceptanceCriteria.map((a) => a.statement) },
    });
    link(`session:${spec.sessionId}`, `spec:${spec.id}`, 'produce', spec.createdAt);
    link(`project:${spec.projectId}`, `spec:${spec.id}`, 'contiene', spec.createdAt);
  }

  for (const plan of plans) {
    add({
      id: `plan:${plan.id}`,
      type: 'plan',
      label: plan.summary.slice(0, 60),
      subtitle: `${plan.steps.length} pasos · ${plan.approvedByUser ? 'aprobado' : 'pendiente'}`,
      tags: ['plan', plan.approvedByUser ? 'approved' : 'pending', ...(plan.editedByUser ? ['edited'] : [])],
      at: plan.generatedAt,
      meta: { summary: plan.summary, risks: plan.risks, generatedBy: plan.generatedBy },
    });
    link(`spec:${plan.specId}`, `plan:${plan.id}`, 'planifica', plan.generatedAt);
    for (const step of plan.steps) {
      const stepId = `step:${plan.id}:${step.id}`;
      add({
        id: stepId,
        type: 'step',
        label: step.title,
        subtitle: step.done ? 'hecho' : 'pendiente',
        tags: ['step', step.done ? 'done' : 'todo'],
        at: plan.generatedAt,
        meta: { description: step.description, dependencies: step.dependsOn },
      });
      link(`plan:${plan.id}`, stepId, 'paso', plan.generatedAt);
      for (const file of step.filesToTouch) {
        const fileId = `file:${plan.projectId}:${file}`;
        add({ id: fileId, type: 'file', label: file, subtitle: 'archivo', tags: ['file'], meta: {} });
        link(stepId, fileId, 'toca', plan.generatedAt);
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
      at: run.startedAt,
      meta: { agent: run.agent, model: run.model, modifiedFiles: run.modifiedFiles },
    });
    link(`project:${run.projectId}`, `run:${run.runId}`, 'ejecuta', run.startedAt);
    if (run.planId) link(`plan:${run.planId}`, `run:${run.runId}`, 'ejecuta', run.startedAt);
    for (const file of run.modifiedFiles) {
      const fileId = `file:${run.projectId}:${file}`;
      add({ id: fileId, type: 'file', label: file, subtitle: 'archivo', tags: ['file'], meta: {} });
      link(`run:${run.runId}`, fileId, 'modifica', run.startedAt);
    }
    const gate = await ctx.repo.getGate(run.runId);
    if (gate) {
      add({
        id: `gate:${gate.id}`,
        type: 'gate',
        label: `QA ${gate.healthScore}/${gate.threshold}`,
        subtitle: gate.passed ? 'aprobado' : 'no aprobado',
        tags: ['gate', gate.passed ? 'passed' : 'failed', gate.hadesRunId],
        at: gate.createdAt,
        meta: { dimensions: gate.dimensions, findings: gate.findings },
      });
      link(`run:${run.runId}`, `gate:${gate.id}`, 'verifica', gate.createdAt);
    }
  }

  for (const report of qaReports) {
    add({
      id: `qa:${report.id}`,
      type: 'qa',
      label: `QA ${report.source} ${report.healthScore}`,
      subtitle: report.status,
      tags: ['qa', report.source, report.status],
      at: report.createdAt,
      meta: { summary: report.summary, findings: report.findings },
    });
    if (report.projectId) link(`project:${report.projectId}`, `qa:${report.id}`, 'recibe QA', report.createdAt);
  }

  // Índice de código real (opcional): funciones/clases/interfaces por archivo.
  if (includeCode) {
    for (const project of projects) {
      const index = await indexCode(project.rootPath, project.id);
      for (const node of index.nodes) add(node);
      for (const edge of index.edges) {
        if (!edges.some((e) => e.id === edge.id)) edges.push(edge);
      }
    }
  }

  return { nodes, edges, generatedAt: new Date().toISOString() };
}

export function vaultRoutes(ctx: AppContext): Hono {
  const app = new Hono();

  app.get('/vault/graph', async (c) =>
    c.json(await buildGraph(ctx, c.req.query('projectId'), c.req.query('includeCode') === 'true')),
  );

  // Solo el grafo de código (símbolos + llamadas + imports + herencia).
  app.get('/vault/code', async (c) => {
    const projectId = c.req.query('projectId');
    const projects = (await ctx.repo.listProjects()).filter((p) => !projectId || p.id === projectId);
    const nodes: VaultNode[] = [];
    const edges: VaultEdge[] = [];
    const stats = { files: 0, symbols: 0, calls: 0, imports: 0 };
    for (const project of projects) {
      const idx = await indexCode(project.rootPath, project.id);
      nodes.push(...idx.nodes);
      edges.push(...idx.edges);
      stats.files += idx.fileCount;
      stats.symbols += idx.symbolCount;
      stats.calls += idx.callEdges;
      stats.imports += idx.importEdges;
    }
    return c.json({ nodes, edges, stats, generatedAt: new Date().toISOString() });
  });

  // Búsqueda por texto sobre el grafo (label/subtitle/meta), rankeada.
  app.get('/vault/search', async (c) => {
    const q = (c.req.query('q') ?? '').trim().toLowerCase();
    if (q.length === 0) return c.json([] as VaultSearchResult[]);
    const graph = await buildGraph(ctx, c.req.query('projectId'));
    const results: VaultSearchResult[] = [];
    for (const node of graph.nodes) {
      const haystack = `${node.label} ${node.subtitle} ${node.tags.join(' ')} ${JSON.stringify(node.meta)}`.toLowerCase();
      const labelHit = node.label.toLowerCase().includes(q) ? 3 : 0;
      const count = haystack.split(q).length - 1;
      const score = labelHit + count;
      if (score > 0) results.push({ node, score });
    }
    results.sort((a, b) => b.score - a.score);
    return c.json(results.slice(0, 25));
  });

  // Timeline: nodos con marca temporal, orden descendente.
  app.get('/vault/timeline', async (c) => {
    const graph = await buildGraph(ctx, c.req.query('projectId'));
    const entries: VaultTimelineEntry[] = graph.nodes
      .filter((n) => typeof n.at === 'string' && n.at.length > 0)
      .map((n) => ({ id: n.id, at: n.at as string, type: n.type, label: n.label, description: n.subtitle }))
      .sort((a, b) => (a.at < b.at ? 1 : -1));
    return c.json(entries.slice(0, 200));
  });

  // Comunidades por componentes conexas (label propagación simple).
  app.get('/vault/communities', async (c) => {
    const graph = await buildGraph(ctx, c.req.query('projectId'));
    const adjacency = new Map<string, Set<string>>();
    for (const n of graph.nodes) adjacency.set(n.id, new Set());
    for (const e of graph.edges) {
      adjacency.get(e.from)?.add(e.to);
      adjacency.get(e.to)?.add(e.from);
    }
    const communityOf = new Map<string, string>();
    let counter = 0;
    for (const node of graph.nodes) {
      if (communityOf.has(node.id)) continue;
      const label = `c${(counter += 1)}`;
      const stack = [node.id];
      while (stack.length > 0) {
        const id = stack.pop()!;
        if (communityOf.has(id)) continue;
        communityOf.set(id, label);
        for (const next of adjacency.get(id) ?? []) if (!communityOf.has(next)) stack.push(next);
      }
    }
    const groups = new Map<string, string[]>();
    for (const [id, label] of communityOf) {
      const list = groups.get(label) ?? [];
      list.push(id);
      groups.set(label, list);
    }
    const typeById = new Map(graph.nodes.map((n) => [n.id, n.type]));
    const communities: VaultCommunity[] = [...groups.entries()].map(([id, nodeIds]) => {
      const counts = new Map<string, number>();
      for (const n of nodeIds) {
        const t = typeById.get(n) ?? 'unknown';
        counts.set(t, (counts.get(t) ?? 0) + 1);
      }
      const dominant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'mixed';
      return { id, label: `${dominant} (${nodeIds.length})`, nodeIds, size: nodeIds.length };
    });
    communities.sort((a, b) => b.size - a.size);
    return c.json(communities);
  });

  // Búsqueda semántica local (embeddings Ollama con fallback hash).
  app.get('/vault/semantic', async (c) => {
    const q = (c.req.query('q') ?? '').trim();
    if (q.length === 0) return c.json({ source: 'hash', results: [] });
    const graph = await buildGraph(ctx, c.req.query('projectId'));
    const query = await embedText(q);
    const scored = await Promise.all(
      graph.nodes.map(async (node) => {
        const text = `${node.label} ${node.subtitle} ${node.tags.join(' ')} ${JSON.stringify(node.meta)}`;
        const { vector } = await embedText(text);
        return { node, score: cosine(query.vector, vector) };
      }),
    );
    scored.sort((a, b) => b.score - a.score);
    return c.json({ source: query.source, results: scored.slice(0, 25) });
  });

  // Exportación estilo Obsidian: notas markdown por entidad en un único documento.
  app.get('/vault/export', async (c) => {
    const graph = await buildGraph(ctx, c.req.query('projectId'));
    const lines: string[] = ['# SystemEpsilon Vault Export', `> Generado: ${graph.generatedAt}`, ''];
    for (const node of graph.nodes) {
      if (node.type === 'file') continue;
      lines.push(`## ${node.label}`);
      lines.push(`- tipo: ${node.type}`);
      if (node.subtitle) lines.push(`- resumen: ${node.subtitle}`);
      if (node.at) lines.push(`- fecha: ${node.at}`);
      if (node.tags.length > 0) lines.push(`- tags: ${node.tags.map((t) => `#${t}`).join(' ')}`);
      const meta = node.meta as { problem?: string; summary?: string; content?: string };
      if (meta.problem) lines.push('', meta.problem);
      if (meta.content) lines.push('', meta.content);
      if (meta.summary) lines.push('', meta.summary);
      const rel = graph.edges.filter((e) => e.from === node.id || e.to === node.id);
      if (rel.length > 0) {
        lines.push('', '### Relaciones');
        for (const e of rel) lines.push(`- ${e.from} --${e.label}--> ${e.to}`);
      }
      lines.push('', '---', '');
    }
    return c.text(lines.join('\n'));
  });

  return app;
}
