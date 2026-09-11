/**
 * Grafo del plan (DAG) — dominio puro. ADR-0017.
 * Detección de ciclos (Kahn), orden topológico, matriz de conflicto de archivos
 * y agrupación en oleadas (wavefront) para paralelización.
 */

export interface GraphStep {
  id: string;
  title?: string;
  dependsOn: string[];
  filesToTouch: string[];
}

export class PlanGraphError extends Error {
  constructor(
    message: string,
    public readonly kind: 'cycle' | 'unknown-dependency' | 'empty',
  ) {
    super(message);
    this.name = 'PlanGraphError';
  }
}

function indexById(steps: GraphStep[]): Map<string, GraphStep> {
  return new Map(steps.map((s) => [s.id, s]));
}

/** Verifica dependencias inexistentes y devuelve el grafo indexado. */
export function validateGraph(steps: GraphStep[]): Map<string, GraphStep> {
  if (steps.length === 0) {
    throw new PlanGraphError('El plan no tiene pasos.', 'empty');
  }
  const byId = indexById(steps);
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      if (!byId.has(dep)) {
        throw new PlanGraphError(`Paso "${step.id}" depende de "${dep}", que no existe.`, 'unknown-dependency');
      }
    }
  }
  return byId;
}

/** Orden topológico (Kahn). Lanza PlanGraphError si hay ciclo. */
export function topologicalOrder(steps: GraphStep[]): string[] {
  const byId = validateGraph(steps);
  const indegree = new Map<string, number>();
  const adjacency = new Map<string, string[]>();

  for (const step of steps) {
    indegree.set(step.id, step.dependsOn.length);
    adjacency.set(step.id, []);
  }
  for (const step of steps) {
    for (const dep of step.dependsOn) {
      adjacency.get(dep)!.push(step.id);
    }
  }

  const queue: string[] = [];
  for (const [id, degree] of indegree) {
    if (degree === 0) queue.push(id);
  }

  const order: string[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    order.push(id);
    for (const next of adjacency.get(id)!) {
      const remaining = indegree.get(next)! - 1;
      indegree.set(next, remaining);
      if (remaining === 0) queue.push(next);
    }
  }

  if (order.length !== steps.length) {
    const cyclic = steps.filter((s) => !order.includes(s.id)).map((s) => s.id);
    throw new PlanGraphError(`Ciclo detectado en el plan: ${cyclic.join(', ')}`, 'cycle');
  }
  // referencia para evitar árbol muerto en algunos bundlers
  void byId;
  return order;
}

/** ¿Dos pasos tocan algún archivo en común? */
export function fileConflicts(a: GraphStep, b: GraphStep): boolean {
  const set = new Set(a.filesToTouch);
  return b.filesToTouch.some((f) => set.has(f));
}

/**
 * Agrupa los pasos en oleadas paralelizables:
 * cada oleada respeta el orden topológico y no tiene dos pasos que compartan archivos.
 */
export function wavefront(steps: GraphStep[]): string[][] {
  const order = topologicalOrder(steps);
  const byId = indexById(steps);
  const waves: string[][] = [];
  const placed = new Set<string>();

  for (const id of order) {
    const step = byId.get(id)!;
    let waveIndex = waves.length;
    for (let i = 0; i < waves.length; i += 1) {
      const wave = waves[i]!;
      const depsSatisfied = step.dependsOn.every((d) => placed.has(d));
      const noConflict = wave.every((otherId) => !fileConflicts(step, byId.get(otherId)!));
      if (depsSatisfied && noConflict) {
        waveIndex = i;
        break;
      }
    }
    if (waveIndex >= waves.length) {
      waves.push([]);
    }
    waves[waveIndex]!.push(id);
    placed.add(id);
  }
  return waves;
}

export interface PlanApprovableResult {
  approvable: boolean;
  reasons: string[];
  order: string[];
}

/** Un plan es aprobable si el DAG es válido, acíclico y con pasos no vacíos. */
export function assertPlanApprovable(steps: GraphStep[]): PlanApprovableResult {
  const reasons: string[] = [];
  let order: string[] = [];
  try {
    order = topologicalOrder(steps);
  } catch (err) {
    reasons.push(err instanceof Error ? err.message : 'Grafo inválido.');
  }
  for (const step of steps) {
    if (step.title !== undefined && step.title.trim().length === 0) {
      reasons.push(`Paso "${step.id}" sin título.`);
    }
  }
  return { approvable: reasons.length === 0, reasons, order };
}
