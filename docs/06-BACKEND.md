# 06 — Backend

## 1. Stack

| Elemento | Elección | Motivo |
|---|---|---|
| Runtime | Node ≥20 (ESM) | Paridad con SystemHades |
| Lenguaje | TypeScript strict | Seguridad de tipos en contratos |
| HTTP | Hono (`@hono/node-server`, `streamSSE()`) | ADR-0012: tipado TS, SSE declarativo, `@hono/zod-validator` |
| Ejecución TS | `tsx` (dev + start) | Sin build step en backend |
| Validación | Zod 4 + `@hono/zod-validator` | Contratos únicos (Ley 4) |
| DB | Postgres + Drizzle ORM | ADR-0004 / ADR-0013 |
| SSE | `text/event-stream` + `Last-Event-ID` | ADR-0015 |
| Procesos | `node:child_process` | Driver y sidecar |

## 2. Estructura de `apps/api-server`

```
apps/api-server/
├── index.ts                     # bootstrap, montaje de rutas, graceful shutdown
├── http/
│   ├── sessions.routes.ts       # /api/conductor/sessions, /chat
│   ├── plans.routes.ts          # /api/conductor/plans
│   ├── builds.routes.ts         # /api/conductor/builds + streams SSE
│   ├── gate.routes.ts           # /api/conductor/builds/:runId/certify | quality | heal
│   └── meta.routes.ts           # /api/meta (versión, opencode, providers, hades)
├── application/
│   ├── interview.use-case.ts    # orquesta ArchitectLlmPort + repo
│   ├── generate-plan.use-case.ts
│   ├── execute-build.use-case.ts
│   └── certify.use-case.ts
├── domain/
│   ├── state-machine.ts         # DISCOVERY → SPEC_READY → EXECUTION (puro)
│   └── errors.ts
├── infrastructure/
│   ├── llm/architect.{zen,ollama,http}.ts
│   ├── opencode/opencode-cli.adapter.ts
│   ├── opencode/plan-parser.ts
│   ├── opencode/event-normalizer.ts
│   ├── isolation/{git-worktree,snapshot}.ts
│   ├── hades/hades.client.ts
│   └── db/{repositories, migrations}
├── bus/event-log.ts             # append-only a Postgres + fan-out a suscriptores SSE
└── job-queue.ts                 # cola de plan/build/audit
```

## 3. Endpoints

| Método | Ruta | Descripción | Stream |
|---|---|---|---|
| GET | `/api/meta` | Versión de contratos, opencode, persistencia, hades (opcional) | — |
| GET | `/api/health` | Salud del servicio | — |
| GET | `/api/projects` · POST `/api/projects` | Listar / registrar proyecto | — |
| POST | `/api/sessions` · GET `/api/sessions/:id` | Crear / consultar sesión | — |
| POST | `/api/sessions/:id/chat` | Turno del Arquitecto | **SSE** (`token`/`fallback`/`done`) |
| POST | `/api/sessions/:id/spec` | Persistir spec | — |
| POST | `/api/plans` | Generar plan (agente `epsilon-planner`) | — |
| GET/PUT | `/api/plans/:id` | Ver / editar plan | — |
| POST | `/api/plans/:id/approve` | Aprobar plan | — |
| POST | `/api/builds` | Ejecutar build (agente `epsilon-builder`) | 202 + runId |
| GET | `/api/builds/:runId/stream` | **SSE** de ejecución (reanudable) | **SSE** |
| POST | `/api/builds/:runId/verify` | **Compuerta interna** `{ threshold?, autoCorrect?, maxAttempts? }` | — |
| POST | `/api/builds/:runId/autoheal` | Bucle de auto-corrección interno (F6) | **SSE** (mismo stream) |
| POST | `/api/builds/:runId/certify` | Hades (opcional, diferido, entrante) | — |
| GET | `/api/builds/:runId/gate` | Último `QualityGateResult` | — |
| POST | `/api/builds/:runId/abort` · `/cancel` | Cancelar (mata el árbol de OpenCode y limpia el worktree) | — |
| GET | `/api/models` · POST `/api/models/refresh` | Registro de modelos (keyless) | — |
| GET/PUT | `/api/roles` · `/api/roles/:role` | Enlaces de rol (hot-swap) | — |
| POST | `/api/qa/intake` | **QA entrante** (Hades → Epsilon) | — |
| GET | `/api/qa/reports` · `/api/qa/reports/:id` | Revisar QA | — |
| POST | `/api/qa/reports/:id/approve` · `/reject` | Decidir QA | — |
| POST | `/api/qa/reports/:id/execute` | Ejecutar corrección desde Epsilon (crea run `heal`) | **SSE** (run nuevo) |

### 4.1 Event log append-only y reanudación estándar (ADR-0015)

- Cada `StreamEvent` se **escribe primero** en `stream_events` con `seq` monotónico (secuencia de Postgres); luego se notifica a los suscriptores activos (in-memory sincronizado o `pg_notify`). Un reinicio no pierde eventos.
- Cada evento SSE incluye `id: <seq>`. Al reconectar, el navegador envía automáticamente `Last-Event-ID: <seq>`; el servidor reproduce desde ahí. **No** se usa `?since=`.
- `stream_events` es la fuente de recuperación (retención configurable, `EVENTS_RETENTION_DAYS`).

```ts
res.set({
  'Content-Type': 'text/event-stream',
  'Cache-Control': 'no-cache, no-transform',
  Connection: 'keep-alive',
  'X-Accel-Buffering': 'no',
});
res.flushHeaders();
// const lastId = Number(req.header('Last-Event-ID') ?? 0);
// replay desde stream_events WHERE run_id = ? AND seq > lastId
// heartbeat cada 15s; req.on('close') => unsubscribe
```

## 5. Cola de jobs

- `enqueueJob({ kind, payload })` → `{ jobId }`; estado en DB + en memoria.
- Worker único por tipo en MVP (`plan`, `build`, `audit`), ampliable a pool (Nivel 1).
- Backpressure: `EPSILON_MAX_WORKERS` (default 1).
- Reintentos con backoff solo para fallos transitorios (p. ej. Hades no listo).

## 6. Persistencia (Postgres)

### Esquema (tablas)

| Tabla | Propósito |
|---|---|
| `projects` | Proyectos registrados |
| `chat_sessions` | Sesiones de entrevista + fase + modelo |
| `chat_messages` | Mensajes (role, content, phase) |
| `specs` | Specs formales |
| `plans` | Planes (JSONB steps, rawMarkdown, editado/aprobado) |
| `agent_runs` | Ejecuciones plan/build/heal + aislamiento + archivos |
| `stream_events` | Eventos (opcional; para replay/auditoría) |
| `quality_gates` | Resultados de Hades + correlación |
| `decisions` | ADR-decisiones de runtime (memoria del sistema) |
| `qa_reports` | QA entrante (Hades interno/externo) para revisión y aprobación |
| `settings` | Configuración en runtime (umbral, proveedores on/off) |

- Migraciones versionadas (SQL plano o Drizzle; decisión menor en F1).
- `JSONB` para `steps`/`findings`/`raw`; columnas tipadas para consultas.
- Auto-migración al arrancar, con `embedded-postgres` como fallback sin Docker (patrón Hades).

## 7. Configuración (`.env`)

```dotenv
EPSILON_API_PORT=8790
DATABASE_URL=postgres://postgres:postgres@localhost:5432/epsilon
QUALITY_THRESHOLD=85
QUALITY_MAX_ATTEMPTS=3
EPSILON_MAX_WORKERS=1

# OpenCode
OPENCODE_BIN=C:\ruta\a\opencode.exe
# Provider del arquitecto (MVP)
ARCHITECT_PROVIDER=opencode-zen
ARCHITECT_MODEL=opencode/CHANGEME

# Hades
HADES_URL=http://localhost:8787
HADES_MANAGED=false
HADES_SHARED_SECRET=
HADES_ALLOWED_ROOTS=C:\Users\USUARIO\Documents\Samuel

# Aislamiento
ISOLATION_MODE=git-worktree+snapshot
SNAPSHOT_DIR=.epsilon/snapshots
```

## 8. Observabilidad

- **Logs estructurados** JSON con `traceId`, `runId`, `projectId`.
- **Audit trail** persistido: todo prompt enviado, todo comando, todo diff, todo score.
- **Coste/tokens:** si el evento de OpenCode los expone, se acumulan por run.
- `GET /api/meta` reporta versiones (Epsilon, contratos, OpenCode, Hades).

## 9. Robustez (lecciones de SystemHades)

- `process.on('uncaughtException'|'unhandledRejection')` sin tumbar el server.
- Graceful shutdown: cerrar streams, matar hijos con `tree-kill` (o Windows Job Object), drenar cola.
- Self-hosting guard: no spawne-ar el propio servicio recursivamente.
- Timeouts en todo proceso externo.

---
[← Integración Hades](05-HADES-INTEGRACION.md) · [Índice](../README.md) · [Siguiente: Frontend →](07-FRONTEND-DASHBOARD.md)
