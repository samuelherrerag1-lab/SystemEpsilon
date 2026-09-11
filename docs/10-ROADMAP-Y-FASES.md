# 10 — Roadmap y fases

> Regla: no se inicia una fase sin cerrar el criterio de salida de la anterior. Cada fase produce un artefacto verificable.

> **Ley 1 aplica a todas las fases:** ninguna fase introduce claves de proveedor; todo modelo pasa por OpenCode. Las pruebas con procesos de OpenCode deben usar puertos dedicados y gestionar solo sus propios PID (nunca matar procesos por nombre).

## Resumen

| # | Fase | Alcance | Depende | Criterio de salida |
|---|---|---|---|---|
| **F0** | Descubrimiento OpenCode | Corridas de humo reales con `--agent plan`/`--agent build`; **sondear `opencode serve`** (`/global/health`, `/config/providers`, `/agent`, `/event`, `model` por turno, `format json_schema`, `/session/:id/diff`); captura del esquema de eventos | — | `docs/OPENCODE_EVENT_SCHEMA.md` + `docs/OPENCODE_SERVER_PROBE.md` con evidencia real |
| **F1** | Andamiaje + Driver | Monorepo **pnpm+Turborepo**, **Hono**, **Drizzle**, contratos Zod, event log + `Last-Event-ID`, puertos segregados (servidor primario + CLI fallback), **test de arranque keyless**, hot-swap básico | F0 | Stream de prueba llega al cliente; cambio de modelo aplica al siguiente turno; `pnpm typecheck` verde |
| **F2** | Capa Arquitecto | State machine, `architect-chat`, `spec-compiler`, persistencia, Panel 1 | F1 | Entrevista de 3 turnos produce `TechnicalSpec` válida persistida |
| **F3** | Capa Plan | `generatePlan` (`--agent plan`), `plan-parser`, Panel 2 editable | F2 | Plan estructurado editable; **hash del árbol sin cambios tras plan** |
| **F4** | Capa Build | `executeBuild` (`--agent build`), aislamiento worktree+snapshot, SSE, Panel 3 | F3 | Build en vivo sin cortes en Windows; diff visible; rollback probado |
| **F5** | Compuerta Hades | `hades-sdk` (ACL), certify, Health Score, SwarmTree/DimensionalPanel | F4 | Un build real obtiene `QualityGateResult` con score y hallazgos |
| **F6** | Bucle de calidad | Auto-corrección (handoff → heal → re-auditar), máx. intentos, comparativa | F5 | Score sube o se detiene limpio con evidencia |
| **F7** | Endurecimiento | Seguridad, offline, límites, auditoría, tests completos | F6 | Suite + typecheck verdes; smoke E2E; checklist de seguridad |
| **F8** | Equipo multi-modelo | Nivel 1: enlaces por rol, workers paralelos, fan-out/fan-in | F7 | 2+ proveedores; partición por `filesToTouch`; merge determinista |

## MVP (recomendado)

**F0 → F6** con **mono-agente Zen**. Es el producto mínimo útil: entrevista → spec → plan → build → certificación → autocorrección.

Fuera del MVP: Nivel 1/2 del enjambre (F8), QA-solver (compuerta 3), plugin system, modo CI.

## Matriz de hardening por fase (de `docs/21`)

```mermaid
graph LR
  subgraph F0_F1 [F0-F1: Fundación]
    D1[Hono + Drizzle ORM]
    D2[pnpm + Turborepo]
    D3[RFC 8895 SSE Resync / Last-Event-ID]
    D6[tree-kill / Windows Job Objects]
  end
  subgraph F2_F4 [F2-F4: Cognitivo y Build]
    D4[jsonrepair en Plan Parser]
    D5[Postgres Advisory Lock en Git]
    DAG[DAG + matriz de conflicto]
  end
  subgraph F5_F8 [F5-F8: Calidad y Enjambre]
    D7[Hades ACL Circuit Breaker]
    D9[Wavefront Scheduler]
  end
  F0_F1 --> F2_F4 --> F5_F8
```

| Fase | Hardening incorporado |
|---|---|
| F0/F1 | Hono (ADR-0012), Drizzle (ADR-0013), pnpm+Turborepo (ADR-0014), event log + `Last-Event-ID` (ADR-0015), `tree-kill` |
| F2/F3 | Puertos segregados (ADR-0016), `jsonrepair` + cadena de fallback, DAG de plan (ADR-0017) |
| F4 | Advisory lock por proyecto en worktrees, reintentos con backoff |
| F5 | Circuit breaker del ACL de Hades |
| F8 | Wavefront scheduler (paralelización por oleadas) |

## Detalle por fase

### F0 — Descubrimiento OpenCode (bloqueante)
- Ejecutar plan y build sobre un repo desechable.
- Capturar la salida cruda `--format json`.
- Documentar tipos de evento, formato de `part`, eventos de diff, tokens/coste, errores.
- **Entregable crítico** porque el parser depende de esto.

### F1 — Andamiaje + Driver
- `packages/contracts` (Zod), esqueleto `apps/api-server`, bus de eventos.
- `OpencodeCliAdapter`: `resolveOpencodeExe`, `buildArgs`, spawn, normalizador.
- `GET /api/health` y `GET /api/meta`.
- EventSource mínimo en el dashboard que pinta líneas.

### F2 — Arquitecto
- `ArchitectStateMachine` (dominio puro) con tests.
- Adaptador LLM (Zen) para el chat.
- Persistencia: `chat_sessions`, `chat_messages`, `specs`.
- Panel 1 con render de spec y CTA.

### F3 — Plan
- Prompt de plan con contrato JSON; `plan-parser` con fallback heurístico.
- Aislamiento de lectura: verificación de hash antes/después (test explícito de no-mutación).
- Panel 2 con tarjetas colapsables y edición.

### F4 — Build
- `IsolationPort`: git worktree + snapshot.
- `executeBuild` con SSE; `event-normalizer` → `StreamEvent`.
- Panel 3: líneas por tipo, diff viewer, archivos modificados.
- Prueba de rollback forzando un fallo.

### F5 — Hades
- `packages/hades-sdk`: cliente HTTP + SSE + normalización a `QualityGateResult`.
- `certify.use-case` y `gate.routes`.
- UI: `SwarmTree`, `DimensionalPanel`, `FindingList`.

### F6 — Bucle de calidad
- `feedBackToOpencode`: handoff de Hades → build de corrección.
- Política de intentos y corte por estancamiento.
- Comparativa de scores entre intentos.

### F7 — Endurecimiento
- Checklist de [08](08-SEGURIDAD-Y-AISLAMIENTO.md) §11.
- Tests unitarios de dominio + integración con binario real + E2E.
- Documentación de usuario.

### F8 — Equipo multi-modelo (futuro)
- `RoleBinding` por proveedor; workers concurrentes; `WorkPacket`/`SwarmPlan`.
- Partición anti-solapamiento por `filesToTouch`.
- Integrador de merges.

## Hitos de valor

| Hito | Al cerrar | Valor |
|---|---|---|
| Demo cognitiva | F3 | "Hablé y obtuve un plan sin tocar el repo" |
| Demo ejecutora | F4 | "Aprobé y vi el código cambiar en vivo" |
| Demo certificada | F5 | "Hades dijo que quedó bien" |
| Producto | F6 | "Se corrige solo hasta certificar" |
| Escala | F8 | "Un equipo de modelos trabajando" |

---
[← Skills](09-SKILLS-Y-EXTENSIBILIDAD.md) · [Índice](../README.md) · [Siguiente: Riesgos →](11-RIESGOS.md)
