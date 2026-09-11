# 02 — Contratos de datos

> Principio heredado de `Cerebro-de-Agentes`: **Zod primero, no duplicar schemas**. Este documento define la única verdad compartida entre `epsilon-api`, `epsilon-dashboard` y los adaptadores. Se implementan en `packages/contracts`.

## 1. Tipos base

```ts
/** Envoltura de error uniforme en toda la API. */
export interface ApiError {
  error: string;          // código máquina (snake_case)
  message: string;        // texto humano
  issues?: unknown[];      // detalles Zod si aplica
  traceId?: string;
}

/** Toda entidad persistida expone id + timestamps ISO-8601 UTC. */
export interface Entity {
  id: string;             // uuid v4
  createdAt: string;      // ISO
  updatedAt: string;      // ISO
}
```

## 2. Proyecto objetivo

```ts
export const ProjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  rootPath: z.string().min(1),          // ruta absoluta
  isGitRepo: z.boolean(),
  detectedStack: z.array(z.string()),    // p.ej. ["node","vite","react"]
  defaultBranch: z.string().optional(),
  createdAt: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;
```

## 3. Capa 1 — Entrevista y Spec

```ts
export const ArchitectPhaseSchema = z.enum(['DISCOVERY', 'SPEC_READY', 'EXECUTION']);
export type ArchitectPhase = z.infer<typeof ArchitectPhaseSchema>;

export const ChatRoleSchema = z.enum(['user', 'architect', 'system']);

export const ChatMessageSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  role: ChatRoleSchema,
  content: z.string(),
  phase: ArchitectPhaseSchema,
  specCandidate: z.boolean().default(false),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatSessionSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  phase: ArchitectPhaseSchema,
  model: z.string(),                     // provider/model del arquitecto
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ChatSession = z.infer<typeof ChatSessionSchema>;
```

### Spec técnica formal

```ts
export const AcceptanceCriterionSchema = z.object({
  id: z.string(),
  statement: z.string().min(1),
  verifiableBy: z.enum(['test', 'manual', 'hades', 'build']),
});

export const TechnicalSpecSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  projectId: z.string().uuid(),
  title: z.string().min(1),
  problem: z.string().min(1),
  acceptanceCriteria: z.array(AcceptanceCriterionSchema).min(1),
  dataContracts: z.array(z.object({ name: z.string(), schema: z.string() })),
  edgeCases: z.array(z.string()),
  outOfScope: z.array(z.string()),
  openQuestions: z.array(z.string()),
  rawMarkdown: z.string(),               // bloque ```spec ...```
  createdAt: z.string(),
});
export type TechnicalSpec = z.infer<typeof TechnicalSpecSchema>;
```

**Regla de madurez:** una spec pasa a `SPEC_READY` solo si tiene ≥1 criterio de aceptación verificable y `openQuestions` resueltas o explícitamente diferidas.

## 4. Capa 2a — Plan de ejecución

```ts
export const PlanStepSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string(),
  filesToTouch: z.array(z.string()),     // rutas relativas al proyecto
  dependsOn: z.array(z.string()).default([]),
  done: z.boolean().default(false),
});
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const ExecutionPlanSchema = z.object({
  id: z.string().uuid(),
  specId: z.string().uuid(),
  projectId: z.string().uuid(),
  summary: z.string().min(1),
  risks: z.array(z.string()),
  steps: z.array(PlanStepSchema).min(1),
  rawMarkdown: z.string(),               // salida cruda del agente `plan`
  generatedBy: z.string(),               // provider/model usado
  editedByUser: z.boolean().default(false),
  approvedByUser: z.boolean().default(false),
  generatedAt: z.string(),
});
export type ExecutionPlan = z.infer<typeof ExecutionPlanSchema>;
```

**Puerta de aprobación:** `executeBuild` rechaza cualquier plan con `approvedByUser === false`. El build nunca inventa pasos.

## 5. Capa 2b — Stream de ejecución

```ts
export const StreamEventTypeSchema = z.enum([
  'phase',        // cambio plan→build, inicio/fin de paso
  'reasoning',    // 💭 razonamiento del modelo
  'text',         // texto libre del agente
  'tool',         // 🔧 invocación de herramienta
  'file_edit',    // 📝 diff de archivo
  'step_start',
  'step_finish',
  'error',
  'done',
]);
export type StreamEventType = z.infer<typeof StreamEventTypeSchema>;

export const StreamEventSchema = z.object({
  runId: z.string(),
  seq: z.number().int().nonnegative(),   // orden monotónico por run
  type: StreamEventTypeSchema,
  at: z.string(),
  text: z.string().optional(),
  tool: z.object({
    name: z.string(),
    title: z.string().optional(),
    status: z.string().optional(),
    input: z.unknown().optional(),
  }).optional(),
  file: z.object({
    path: z.string(),
    diff: z.string().optional(),
    added: z.number().optional(),
    removed: z.number().optional(),
  }).optional(),
  raw: z.unknown().optional(),           // evento JSON original de OpenCode
});
export type StreamEvent = z.infer<typeof StreamEventSchema>;
```

`seq` permite detectar huecos y re-sincronizar tras una reconexión SSE.

## 6. Ejecución (AgentRun)

```ts
export const AgentRunPhaseSchema = z.enum(['queued', 'isolating', 'running', 'completed', 'failed']);

export const AgentRunSchema = z.object({
  runId: z.string().uuid(),
  kind: z.enum(['plan', 'build', 'heal']),
  projectId: z.string().uuid(),
  planId: z.string().uuid().optional(),
  agent: z.string(),                     // 'plan' | 'build' | custom
  model: z.string(),                     // provider/model
  isolation: z.object({
    strategy: z.enum(['git-worktree', 'snapshot', 'git-worktree+snapshot']),
    ref: z.string().optional(),           // branch/worktree name
    snapshotId: z.string().optional(),
    baseCommit: z.string().optional(),
  }),
  phase: AgentRunPhaseSchema,
  modifiedFiles: z.array(z.string()),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;
```

## 7. Capa 3 — Resultado de la compuerta de calidad

```ts
export const QualityGateResultSchema = z.object({
  id: z.string().uuid(),
  buildRunId: z.string().uuid(),         // AgentRun de Epsilon
  hadesRunId: z.string(),                // runId dentro de Hades
  healthScore: z.number().min(0).max(100),
  threshold: z.number().min(0).max(100).default(85),
  passed: z.boolean(),
  dimensions: z.object({
    architecture: z.number(),
    visual: z.number(),
    feedback: z.number(),
    accessibility: z.number(),
  }),
  findings: z.array(z.object({
    id: z.string(),
    severity: z.string(),
    title: z.string(),
    surface: z.string(),
  })),
  attempt: z.number().int().positive().default(1),
  reauditRunId: z.string().optional(),
  handoffPath: z.string().optional(),
  createdAt: z.string(),
});
export type QualityGateResult = z.infer<typeof QualityGateResultSchema>;
```

## 8. Proveedores y roles (preparación multi-modelo)

```ts
export const AgentRoleSchema = z.enum(['architect', 'planner', 'builder', 'verifier', 'documenter']);

export const ProviderConfigSchema = z.object({
  id: z.string(),                        // 'opencode-zen' | 'opencode-go' | 'tokenrouter' | 'ollama'
  label: z.string(),
  models: z.array(z.string()),           // provider/model válidos
  rateLimitRpm: z.number().optional(),
  tier: z.enum(['free', 'paid', 'local']),
  enabled: z.boolean().default(true),
});
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

export const RoleBindingSchema = z.object({
  role: AgentRoleSchema,
  providerId: z.string(),
  model: z.string(),
  agent: z.string().optional(),          // agente de OpenCode (plan/build/custom)
});
export type RoleBinding = z.infer<typeof RoleBindingSchema>;
```

## 9. Versionado de contratos

- `packages/contracts` publica `CONTRACTS_VERSION` (semver).
- La API expone `GET /api/meta` con versión de contratos y capacidades.
- Cambios incompatibles suben major y crean un ADR.
- Todo payload entrante se valida con `.safeParse`; nunca se confía en `req.body`.

## 10. Eventos SSE (formato de cable)

| `event:` | `data:` | Uso |
|---|---|---|
| `snapshot` | `StreamEvent` o resumen | Estado consolidado |
| `stream` | `StreamEvent` | Evento incremental |
| `job` | `{status, log}` | Progreso de cola |
| `gate` | `QualityGateResult` | Resultado de Hades |
| `done` | `{}` | Fin de stream |
| `error` | `ApiError` | Fallo |

## 11. DTO (Zod) vs. invariantes de dominio

Aclaración de responsabilidades (evita el *Anemic Domain Model* sin romper la Ley 4):

| Artefacto | Ubicación | Rol |
|---|---|---|
| **DTO / Esquema Zod** | `@epsilon/contracts` | Validación de fronteras (HTTP/SSE/DB), serialización, tipos inferidos |
| **Invariantes de dominio** | `@epsilon/domain` (funciones puras y value objects) | Reglas que no dependen de I/O |

Ejemplos de invariantes puros (no métodos mutables, para mantener el dominio testeable):

```ts
// domain/plan.ts — funciones puras
export function assertPlanApprovable(plan: PlanDraft): Result<void, PlanError>;
export function markSpecReady(spec: TechnicalSpec): Result<TechnicalSpec, string[]>;
export function topologicalOrder(steps: PlanStep[]): Result<string[], 'cycle'>;
export function fileConflicts(a: PlanStep, b: PlanStep): boolean;
```

- `TechnicalSpec` pasa a `SPEC_READY` solo si `openQuestions` está resuelto y hay ≥1 criterio verificable.
- Un `ExecutionPlan` solo se aprueba si el **DAG es acíclico** y los pasos son no vacíos (ADR-0017).
- Los DTO Zod se usan para **entrar y salir**; los invariantes se aplican en los casos de uso antes de persistir.

---
[← Arquitectura](01-ARQUITECTURA.md) · [Índice](../README.md) · [Siguiente: Modelos y Agentes →](03-MODELOS-Y-AGENTES.md)
