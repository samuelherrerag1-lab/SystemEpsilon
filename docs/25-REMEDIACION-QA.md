# 25 — Remediación del informe QA de Antigravity

> Respuesta al informe `INFORME_QA_Y_ANALISIS_BRECHAS.md` (Antigravity, sept-2026). Se evaluó cada hallazgo; abajo, qué era válido, qué ya estaba resuelto y qué se implementó.

## 1. Resumen

El informe es **preciso y de alto valor**. Confirmó brechas reales (Windows, timeouts, I/O síncrono, falta de tests de integración, cancelación) y algunos puntos ya resueltos o leídos de una versión anterior de la documentación.

| Dimensión | Antes | Ahora |
|---|---|---|
| Arquitectura limpia | 9.0 | 9.0 (sin cambios; sigue pura) |
| Tests | 3.0 (4 suites) | **~7.0** (7 suites, **36 tests**: API, contratos, parser, dominio) |
| Resiliencia Windows | 4.0 | **~7.5** (worktree remove/branch -D + backoff + kill de árbol) |
| Rendimiento HTTP | 5.0 | **~7.5** (I/O asíncrono en indexador y aislamiento) |
| Completitud | 6.5 | 6.5 (wavefront sigue pendiente) |

## 2. Hallazgos evaluados

| # | Hallazgo | Veredicto | Acción |
|---|---|---|---|
| 1 | Docs indican Express 5 | ❌ **Desactualizado** | `docs/01` y `docs/06` **ya** describen Hono (ADR-0012) |
| 2 | `docs/05` no refleja ADR-0018 | ❌ **Desactualizado** | `docs/05` ya fue reescrito para Hades entrante |
| 3 | WebSockets vs SSE | ❌ **Desactualizado** | `docs/00`/`01` no asumen WS; el transporte es SSE (ADR-0015) |
| 4 | Fallback silencioso a memoria | ✅ **Válido** | Header `X-Epsilon-Storage` + **aviso visual** de modo volátil |
| 5 | Sin tests de API/contratos/adaptadores | ✅ **Válido y crítico** | +7 tests de integración y de contrato (**36 total**) |
| 6 | Sin endpoint de cancelación efectivo | ✅ **Válido** | `/api/builds/:runId/cancel` + `/abort` efectivo (mata el árbol) |
| 7 | Ejecución secuencial (sin wavefront) | ✅ **Válido** | Pendiente (roadmap F8); el DAG ya está validado |
| 8 | Worktrees sin `git worktree remove` + `EBUSY` | ✅ **Válido** | `cleanup()` con `worktree remove --force`, `branch -D`, `prune` y **backoff** |
| 9 | I/O síncrono (indexador, snapshot) | ✅ **Válido** | Migrado a `fs/promises` (async) |
| 10 | Regex frágil en el indexador | ✅ **Válido** | Pendiente: AST real (Tree-sitter/TS Compiler API) |
| 11 | Sin timeout/kill en OpenCode CLI | ✅ **Válido** | **Timeout** por corrida + **kill del árbol** (`taskkill /T /F` / SIGKILL) |
| 12 | Sin `LISTEN/NOTIFY` (multi-instancia) | ✅ **Válido** | Pendiente (no aplica al diseño local-first single-instance) |
| 13 | Persistencia embebida (SQLite/Turso) | ✅ **Válido** | Pendiente; hoy: Postgres o memoria |

> Nota: el informe cita archivos como `docs/06-ARQUITECTURA-API-REST.md` o `docs/07-SISTEMA-DE-PERSISTENCIA.md`, que **no existen** en este repo (nuestra numeración es `06-BACKEND.md`, `18-DATABASE-SCHEMA.md`). Probablemente analizó una instantánea distinta.

## 3. Cambios implementados (P0/P1)

### P0 — Windows y procesos
- `packages/isolation`: `cleanup()` usa `git worktree remove --force` + `git branch -D` + `git worktree prune`, con `retryWithBackoff` ante `EBUSY/EPERM`. Copia de árbol **asíncrona**.
- `packages/opencode` CLI: **timeout configurable** por corrida, **kill del árbol de procesos** (`taskkill /T /F` en Windows) y mapa de procesos vivos; `abort(id)` ahora **mata** el proceso.
- API: `/api/builds/:runId/cancel` (alias de `/abort`) y cancelación que **limpia el worktree**.

### P1 — Tests y rendimiento
- **Fábrica de app** (`apps/api-server/src/app.ts`) para inyectar contexto en pruebas.
- **7 tests de integración** con Hono (`app.request`): health, meta, idempotencia de proyectos, chat SSE con trace/spec, QA intake/approve, plan+normalización+aprobación, vault graph.
- **Tests de contrato** (Zod) y del **parser de planes** (fallbacks). Total **36 tests**.
- **I/O asíncrono** en `code-indexer` (deja de bloquear el Event Loop).
- Header **`X-Epsilon-Storage`** + banner de modo volátil en el dashboard.

## 4. Pendientes (roadmap)

| Prioridad | Item | Estado |
|---|---|---|
| P1 | AST real (Tree-sitter WASM / TS Compiler API en Worker) para el Vault | ⏳ |
| P2 | Ejecución concurrente wavefront (enjambre) | ⏳ F8 |
| P2 | `pg LISTEN/NOTIFY` (si se multi-instancia) | ⏳ |
| P2 | Persistencia embebida real (SQLite/LibSQL) como alternativa a Postgres | ⏳ |
| P2 | Observabilidad (métricas/tracing) | ⏳ |

---
[← Mejoras y roadmap](24-MEJORAS-Y-ROADMAP.md) · [Índice](../README.md)
