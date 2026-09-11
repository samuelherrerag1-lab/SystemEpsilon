# 17 — Modularidad, fronteras y módulos profundos

> Ley 5: **sin monolitos**. Este documento define cómo se estructura el código para que crezca sin pudrirse, aplicando el vocabulario de *módulos profundos* (interfaz pequeña, implementación rica) y **seams** explícitos.

## 1. Paquetes como módulos profundos

Cada paquete expone una **interfaz pequeña** y esconde una implementación rica. Los consumidores conocen la interfaz, nunca los internals.

| Paquete | Interfaz (lo único público) | Implementación (oculta) |
|---|---|---|
| `@epsilon/contracts` | Esquemas Zod + tipos | — (puro) |
| `@epsilon/domain` | Máquina de estados, políticas (gate, routing, partición) y **grafo del plan (DAG)** | Cálculos puros |
| `@epsilon/opencode` | Puertos segregados `ModelCatalogPort`/`PlanningAgentPort`/`ExecutionAgentPort` | Adaptador servidor + CLI, parser (+`jsonrepair`), normalizador, structured output |
| `@epsilon/verification` | `QualityGatePort` (`verify`) | `InternalVerificationGate` (typecheck/test/build) |
| `@epsilon/hades` | Adaptador de **intake de QA** (opcional) | Mapeo del formato de Hades a `QaReport` |
| `@epsilon/isolation` | `IsolationPort` (`prepare`, `finish`, `rollback`) | git worktree, snapshot FS, backups, ignore-list |
| `@epsilon/persistence` | Repositorios (`sessions`, `plans`, `runs`, `gates`, `settings`) | Postgres, migraciones, embedded fallback |
| `@epsilon/api` | Rutas HTTP + SSE | Composición de todo (única capa que conoce a todos) |
| `@epsilon/ui` | Componentes + tokens | Superficies, primitivas |

**Frontera:** ningún paquete importa internals de otro. Solo su entrada pública.

## 2. Regla de dependencia (Ley 5)

```mermaid
graph TD
  API["@epsilon/api (composición)"] --> APP["casos de uso"]
  APP --> DOMAIN["@epsilon/domain"]
  APP --> PORTS["puertos"]
  ADAPTERS["adaptadores: opencode / hades / isolation / persistence"] -.implementan.-> PORTS
  API --> ADAPTERS
  DOMAIN --> CONTRACTS["@epsilon/contracts"]
  APP --> CONTRACTS
  ADAPTERS --> CONTRACTS
```

- El **dominio** no importa `hono`, `drizzle-orm`, `node:child_process`, `@opencode-ai/sdk`.
- Los **adaptadores** implementan puertos y dependen de contratos.
- La **composición** (`@epsilon/api`) es el único lugar donde se ensambla el grafo (patrón de SystemZeus).

## 3. El *seam* y por qué es real

> "Un adaptador es un seam hipotético; dos adaptadores, un seam real" (codebase-design).

Aquí hay **dos** implementaciones reales de los puertos de agente (`server` y `cli`) y potencialmente **dos** de `QualityGatePort` (interna hoy, Hades/QA-solver después). Por eso los seams están justificados, no son abstracciones especulativas.

```ts
// Puertos segregados (ISP) — cada consumidor depende solo de lo que usa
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

Cada interfaz es pequeña; un único `OpencodeServerAdapter` (y su respaldo CLI) implementa los tres puertos, escondiendo arranque de servidor, sesiones, streaming SSE, permisos, structured output, fallback y parsing.

## 4. La prueba de la eliminación

Para cada módulo: *¿si lo borro, la complejidad desaparece o reaparece en N llamadores?*

| Módulo | Si lo borro… | Veredicto |
|---|---|---|
| `@epsilon/opencode` | Cada caso de uso y la UI tendrían que saber de sesiones, SSE, permisos y hot-swap | **Gana su lugar** |
| `@epsilon/isolation` | Cada build duplicaría worktree+snapshot+rollback | **Gana su lugar** |
| `@epsilon/hades` | Cada caller duplicaría HTTP+SSE+normalización | **Gana su lugar** |
| `@epsilon/contracts` | Se duplicarían tipos y validaciones | **Gana su lugar** |
| un `utils/formatDate` | — | Correcto que sea pequeño |

## 5. Presupuestos anti-monolito

| Regla | Límite | Verificación |
|---|---|---|
| Tamaño por archivo | ≤ 300 líneas (blando), ≤ 500 (duro) | CI / revisión |
| Métodos por clase/interfaz pública | ≤ 8 | revisión |
| Parámetros por función | ≤ 4 (usar objeto) | revisión |
| Dependencias entre paquetes | Solo según §2 | lint de imports |
| Profundidad de carpetas | ≤ 5 | revisión |
| Un archivo, una responsabilidad | — | revisión |

## 6. Módulos anchos conocidos (deuda técnica aceptada y plan de descomposición)

Tomados del análisis de sistemas previos (SystemZeus reportó `local.ts`/`supabase-store.ts` de 321/567 líneas). En Epsilon, si un módulo se vuelve ancho:
1. Extraer la lógica pura al dominio.
2. Definir un contrato (interfaz) que lo discipline.
3. Descomponer por agregado (no por capa técnica).

## 7. Estructura del monorepo

```
SystemEpsilon/
├── apps/
│   ├── api-server/            # @epsilon/api
│   └── dashboard/             # @epsilon/ui + app
├── packages/
│   ├── contracts/
│   ├── domain/
│   ├── opencode/
│   ├── hades/
│   ├── isolation/
│   ├── persistence/
│   └── ui/
├── config/
└── docs/
```

## 8. Profundidad en la UI

La UI también se compone de módulos profundos: `EventLine` (un evento → una línea), `PlanStepCard` (un paso → una tarjeta), `SwarmTree` (un run → un árbol). Ninguno conoce el transporte; reciben datos tipados.

## 9. Definition of Done arquitectónico

- [ ] El módulo expone una interfaz pequeña y documentada.
- [ ] No importa internals de otro módulo.
- [ ] Su lógica pura está en el dominio (testeable sin I/O).
- [ ] Cumple los presupuestos de §5.
- [ ] Pasa la prueba de la eliminación (si aplica).
- [ ] Tiene pruebas en su interfaz (no más allá).

---
[← Agentes y Skills](16-AGENTES-Y-SKILLS.md) · [Índice](../README.md) · [Siguiente: Base de datos →](18-DATABASE-SCHEMA.md)
