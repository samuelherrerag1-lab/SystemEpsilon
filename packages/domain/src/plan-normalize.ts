/**
 * Normalización de dependencias del plan (ADR-0017).
 * El modelo puede referirse a otros pasos por título, slug o número; aquí se
 * remapean a los ids `step-N` de Epsilon y se descartan referencias inexistentes
 * (evita falsos "ciclos" o dependencias rotas).
 */

export interface RawPlanStep {
  title: string;
  description: string;
  filesToTouch: string[];
  dependsOn: string[];
}

export interface NormalizedPlanStep {
  id: string;
  title: string;
  description: string;
  filesToTouch: string[];
  dependsOn: string[];
  done: boolean;
}

function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function normalizePlanSteps(steps: RawPlanStep[]): NormalizedPlanStep[] {
  const ids = steps.map((_, i) => `step-${i + 1}`);
  const lookup = new Map<string, string>();

  steps.forEach((step, i) => {
    const id = ids[i]!;
    const keys = [
      id,
      String(i + 1),
      step.title,
      slug(step.title),
      slug(step.title.split(/\s+/).slice(0, 2).join(' ')),
      slug(step.title.split(/\s+/).slice(0, 3).join(' ')),
    ];
    for (const key of keys) {
      const k = key.trim().toLowerCase();
      if (k.length > 0 && !lookup.has(k)) lookup.set(k, id);
    }
  });

  return steps.map((step, i) => {
    const id = ids[i]!;
    const deps = new Set<string>();
    for (const dep of step.dependsOn) {
      const resolved = lookup.get(dep.trim().toLowerCase()) ?? lookup.get(slug(dep));
      if (resolved && resolved !== id) deps.add(resolved);
    }
    return {
      id,
      title: step.title,
      description: step.description,
      filesToTouch: step.filesToTouch,
      dependsOn: [...deps],
      done: false,
    };
  });
}
