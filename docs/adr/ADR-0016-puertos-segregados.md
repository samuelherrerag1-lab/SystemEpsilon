# ADR-0016 — Puertos segregados (ISP) para el plano de agentes

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode + Antigravity |
| **Fuente** | `docs/21` §2.1 |

## Contexto

El puerto único `CodeAgentPort` mezclaba catálogo de modelos, planificación y ejecución. Un consumidor como el Arquitecto o la UI de configuración no debería depender de `executeBuild`/`abort` (violación del Interface Segregation Principle).

## Decisión

Segregar en el dominio:

```ts
export interface ModelCatalogPort {
  listModels(): Promise<ProviderCatalog>;
  listAgents(): Promise<AgentInfo[]>;
}
export interface PlanningAgentPort {
  generatePlan(input: PlanInput): Promise<ExecutionPlan>;
}
export interface ExecutionAgentPort {
  executeBuild(input: BuildInput, sink: (e: StreamEvent) => void): Promise<BuildResult>;
  abort(sessionId: string): Promise<void>;
}
```

Un solo `OpencodeServerAdapter` (y su fallback CLI) implementa los tres. Los consumidores dependen solo del puerto que usan.

## Consecuencias

- ✅ Menor acoplamiento; interfaces pequeñas (módulos profundos).
- ✅ Tests por capacidad.
- ⚠️ Un adaptador implementa tres interfaces; se mantiene cohesionado internamente.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Un puerto único | Acopla consumidores a capacidades que no usan |
| Tres adaptadores separados | Dispersa la misma lógica de transporte |

---
[← ADR-0015](ADR-0015-event-log-sse.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0017-dag-de-plan.md)
