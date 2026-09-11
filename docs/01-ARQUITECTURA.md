# 01 — Arquitectura

## 1. Decisión estructural

SystemEpsilon se organiza como **monorepo independiente** (pnpm workspaces + Turborepo) bajo **arquitectura hexagonal** (puertos y adaptadores), heredada de SystemZeus:

```
regla de dependencia:   infraestructura ──▶ aplicación ──▶ dominio
                        (adaptadores)        (casos de uso)   (puro, sin I/O)
```

El dominio no conoce Express, ni Postgres, ni OpenCode, ni Hades. Todo lo externo entra por un **puerto** e implementa un **adaptador**.

## 2. Contexto del sistema (C4 nivel 1)

```mermaid
graph TB
  U[Usuario / Sam] -->|lenguaje natural| E[SystemEpsilon]
  E -->|spawn CLI| OC[OpenCode CLI\n--agent plan / build]
  E -->|HTTP + SSE| H[SystemHades\nSwarm-QA :8787]
  E -->|persiste| PG[(Postgres)]
  OC -->|investiga| CODE[Repositorio objetivo]
  H -->|levanta y audita| APP[App objetivo en runtime]
  CODE -.mismo.-> APP
```

## 3. Contenedores (C4 nivel 2)

| Contenedor | Puerto | Responsabilidad | Tecnología |
|---|---|---|---|
| `epsilon-dashboard` | 5174 | UI de 3 paneles | React 19 + Vite 7 + Tailwind 4 |
| `epsilon-api` | 8790 | Orquestación, entrevista, driver, bridge | Node ≥20 + Hono + TS |
| **SystemHades** (externo) | 8787 | Compuerta de calidad | swarm-qa-studio existente |
| **OpenCode CLI** (externo) | — | Plan y Build | v1.18+ |
| Postgres | 5432 | Persistencia | Postgres/Supabase o embebido |

## 4. Componentes de `epsilon-api`

```mermaid
graph LR
  subgraph Dominio
    SPEC[Spec / Plan / Event / Gate]
    SM[ArchitectStateMachine]
  end
  subgraph Aplicación
    UC_CHAT[Caso de uso: entrevistar]
    UC_PLAN[Caso de uso: generar plan]
    UC_BUILD[Caso de uso: ejecutar build]
    UC_GATE[Caso de uso: certificar]
  end
  subgraph Adaptadores
    A_HTTP[HTTP/SSE controller]
    A_ARCH[LLM Architect adapter]
    A_OC[OpenCode CLI adapter]
    A_HADES[Hades client adapter]
    A_REPO[Repo isolator: worktree+snapshot]
    A_DB[Postgres repository]
  end
  A_HTTP --> UC_CHAT & UC_PLAN & UC_BUILD & UC_GATE
  UC_CHAT --> A_ARCH
  UC_PLAN --> A_OC
  UC_BUILD --> A_OC
  UC_BUILD --> A_REPO
  UC_GATE --> A_HADES
  UC_* --> A_DB
  UC_* --> SPEC
  UC_CHAT --> SM
```

### Puertos (interfaces de dominio)

| Puerto | Propósito | Adaptador(es) |
|---|---|---|
| `ArchitectLlmPort` | Turno de entrevista + compilación de spec | OpenCode server (keyless) / Ollama |
| `ModelCatalogPort` | Listar modelos y agentes | OpenCode server/CLI |
| `PlanningAgentPort` | Generar plan | OpenCode `epsilon-planner` |
| `ExecutionAgentPort` | Ejecutar build / abortar | OpenCode `epsilon-builder` |
| `IsolationPort` | Aislar y revertir cambios | git worktree + snapshot FS |
| `QualityGatePort` | Verificar un build | `InternalVerificationGate` (por defecto) / Hades (opcional, entrante) |
| `ConversationRepoPort` | Persistir sesiones/specs/planes/runs | Postgres (Drizzle) |
| `EventLogPort` | Append-only de eventos + replay | Postgres + SSE |

## 5. Flujo principal (secuencia)

```mermaid
sequenceDiagram
  participant U as Usuario
  participant D as Dashboard
  participant API as epsilon-api
  participant ARC as Arquitecto (LLM)
  participant OC as OpenCode CLI
  participant ISO as IsolationPort
  participant G as Verificación interna

  U->>D: Idea en lenguaje natural
  D->>API: POST /chat (stream)
  API->>ARC: Entrevista (DISCOVERY)
  ARC-->>D: Preguntas incisivas
  U->>D: Respuestas
  API-->>D: SPEC_READY (bloque ```spec)
  U->>D: "Solicitar Plan"
  API->>OC: run --agent plan --format json
  OC-->>API: stream JSON (read-only)
  API-->>D: ExecutionPlan estructurado (editable)
  U->>D: Edita y aprueba
  API->>ISO: crear worktree + snapshot
  API->>OC: run --agent build --format json (cwd=worktree)
  OC-->>API: stream JSON (tools, diffs)
  API-->>D: Live execution
  API->>G: verify (typecheck/test/build en aislamiento)
  G-->>API: QualityGateResult (interno)
  API-->>D: Estado de verificación
  note over API,H: Hades es OPCIONAL y entrante (ADR-0018): envía QA a /api/qa/intake; el humano revisa y aprueba
  alt verificación falla
    API->>OC: build de corrección (heal, interno)
  end
```

## 6. Fronteras y reglas

| Regla | Motivo |
|---|---|
| El dominio no importa `hono`, `drizzle-orm`, `node:child_process` | Testabilidad y pureza |
| El driver de OpenCode no conoce la UI | Reutilizable y testeable aislado |
| El bridge de Hades no conoce OpenCode | Dos integraciones independientes |
| Toda mutación pasa por `IsolationPort` | Reversibilidad garantizada |
| Todo artefacto cruza por Zod | No hay contratos implícitos |

## 7. Vista de despliegue

- **Modo local (default):** 3 procesos — `epsilon-api`, `epsilon-dashboard`, `SystemHades`; Postgres en Docker o embebido.
- **Modo sidecar gestionado (opcional):** `epsilon-api` puede arrancar/detener Hades como proceso hijo (patrón `project-manager`), configurable con `HADES_MANAGED=true`.
- **Modo CI (futuro):** `epsilon-api` headless + Hades headless; sin dashboard.

## 8. Decisiones relacionadas

- [ADR-0002: Hades como servicio externo](adr/ADR-0002-hades-servicio-externo.md)
- [ADR-0018: Epsilon construye; Hades entrante](adr/ADR-0018-epsilon-construye-hades-entrante.md)
- [ADR-0003: Plan/Build vía `--agent`](adr/ADR-0003-plan-build-via-agent.md)
- [ADR-0005: Aislamiento de build](adr/ADR-0005-aislamiento-build.md)
- [ADR-0006: Swarm multi-modelo](adr/ADR-0006-swarm-multimodelo.md)

---
[← Visión](00-VISION.md) · [Índice](../README.md) · [Siguiente: Contratos →](02-CONTRATOS-DE-DATOS.md)
