import { jsonrepair } from 'jsonrepair';
import type { PlanDraft, PlanDraftStep } from './ports.js';

/**
 * Parser del plan con cadena de fallback multicapa (docs/04 §8, docs/21 §4.3).
 * Nivel 1 (json_schema) ocurre en el adaptador; aquí van niveles 2-5.
 */

function extractJsonBlock(text: string): string | null {
  // 1) bloque ```json ... ```
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced && fenced[1]) return fenced[1].trim();
  // 2) primer objeto balanceado
  const first = text.indexOf('{');
  const last = text.lastIndexOf('}');
  if (first >= 0 && last > first) return text.slice(first, last + 1);
  return null;
}

function coerceSteps(raw: unknown): PlanDraftStep[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s, i) => {
    const obj = (s ?? {}) as Record<string, unknown>;
    return {
      title: String(obj.title ?? obj.name ?? `Paso ${i + 1}`),
      description: String(obj.description ?? ''),
      filesToTouch: Array.isArray(obj.filesToTouch) ? obj.filesToTouch.map(String) : [],
      dependsOn: Array.isArray(obj.dependsOn) ? obj.dependsOn.map(String) : [],
    };
  });
}

function heuristicFromMarkdown(text: string): PlanDraftStep[] {
  const steps: PlanDraftStep[] = [];
  const lines = text.split(/\r?\n/);
  for (const line of lines) {
    const heading = line.match(/^\s*(?:#{1,6}|\d+[.)])\s+(.+)$/);
    if (!heading) continue;
    const title = heading[1]!.replace(/[*_`]/g, '').trim();
    if (title.length === 0) continue;
    const files = Array.from(line.matchAll(/`([^`]+)`/g)).map((m) => m[1]!);
    steps.push({ title, description: '', filesToTouch: files, dependsOn: [] });
  }
  return steps;
}

export function parsePlan(raw: string): PlanDraft {
  const block = extractJsonBlock(raw);
  if (block) {
    const candidates = [block, safeRepair(block)];
    for (const candidate of candidates) {
      if (!candidate) continue;
      try {
        const parsed = JSON.parse(candidate) as Record<string, unknown>;
        const steps = coerceSteps(parsed.steps);
        if (steps.length > 0) {
          return {
            summary: String(parsed.summary ?? '').trim() || 'Plan generado por OpenCode',
            risks: Array.isArray(parsed.risks) ? parsed.risks.map(String) : [],
            steps,
            rawMarkdown: raw,
          };
        }
      } catch {
        // siguiente nivel
      }
    }
  }

  // Nivel 4: heurística de markdown
  const steps = heuristicFromMarkdown(raw);
  if (steps.length > 0) {
    return { summary: 'Plan reconstruido desde markdown', risks: [], steps, rawMarkdown: raw };
  }

  // Nivel 5: no se pudo parsear
  throw new Error('PLAN_VALIDATION_FAILED: no se pudo extraer un plan válido.');
}

function safeRepair(text: string): string | null {
  try {
    return jsonrepair(text);
  } catch {
    return null;
  }
}
