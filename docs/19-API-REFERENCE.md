# 19 — Referencia de API (epsilon-api)

Base: `http://127.0.0.1:8790`. Todas las respuestas JSON. Errores: `{ error, message, issues?, traceId? }`. SSE donde se indica.

## 1. Meta y salud

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/health` | Salud de Epsilon |
| GET | `/api/meta` | Versión de contratos, transporte OpenCode, estado Hades, modo keyless |

`GET /api/meta` →
```json
{
  "contractsVersion": "0.1.0",
  "keyless": true,
  "opencode": { "transport": "server", "healthy": true, "version": "1.18.30" },
  "hades": { "url": "http://localhost:8787", "healthy": true }
}
```

## 2. Proyectos

| Método | Ruta | Body | Descripción |
|---|---|---|---|
| GET | `/api/projects` | — | Lista |
| POST | `/api/projects` | `{ name, rootPath }` | Registra (valida existencia y stack) |
| POST | `/api/projects/pick-folder` | `{ initialPath? }` | Selector nativo (patrón Hades) |
| GET | `/api/projects/:id` | — | Detalle |

## 3. Arquitecto (entrevista)

| Método | Ruta | Body | Stream |
|---|---|---|---|
| POST | `/api/sessions` | `{ projectId, agent?, model? }` | — |
| GET | `/api/sessions/:id` | — | — |
| POST | `/api/sessions/:id/chat` | `{ message }` | **SSE** |
| POST | `/api/sessions/:id/spec` | `{ spec }` | — |
| GET | `/api/sessions/:id/spec` | — | — |

Eventos SSE de `/chat`: `token`, `message`, `phase`, `spec_candidate`, `done`, `error`.

## 4. Plan

| Método | Ruta | Body | Descripción |
|---|---|---|---|
| POST | `/api/plans` | `{ specId, model? }` | Genera plan (`epsilon-planner`) |
| GET | `/api/plans/:id` | — | Plan estructurado |
| PUT | `/api/plans/:id` | `{ steps?, summary?, risks? }` | Edición humana → `editedByUser=true` |
| POST | `/api/plans/:id/approve` | `{ approved: true }` | `approvedByUser=true` |

`POST /api/plans` → `202 { planId }`; progreso por `GET /api/plans/:id/stream` (SSE).

## 5. Build

| Método | Ruta | Body | Descripción |
|---|---|---|---|
| POST | `/api/builds` | `{ planId }` | 422 si el plan no está aprobado |
| GET | `/api/builds/:runId/stream` | `Last-Event-ID` (header) | **SSE** de ejecución |
| POST | `/api/builds/:runId/abort` | — | Cancela (propaga a OpenCode) |
| POST | `/api/builds/:runId/revert` | `{ messageId? }` | Revierte |
| GET | `/api/builds/:runId/diff` | — | `FileDiff[]` |
| GET | `/api/builds/:runId/todo` | — | Progreso de pasos |
| POST | `/api/builds/:runId/permission` | `{ permissionId, response, remember? }` | Responde permiso |

Eventos SSE: `snapshot`, `stream` (`StreamEvent`), `permission`, `done`, `error`.

## 6. Compuerta de calidad

| Método | Ruta | Body | Descripción |
|---|---|---|---|
| POST | `/api/builds/:runId/verify` | `{ threshold?, autoCorrect?, maxAttempts? }` | **Compuerta interna** (typecheck/test/build) |
| POST | `/api/builds/:runId/autoheal` | `{ threshold?, maxAttempts? }` | Bucle de auto-corrección interno (F6) |
| POST | `/api/builds/:runId/certify` | `{ missionId?, threshold? }` | Hades (opcional/diferido) |
| GET | `/api/builds/:runId/gate/stream` | — | **SSE** de certificación |
| GET | `/api/builds/:runId/gate` | — | Último `QualityGateResult` |
| POST | `/api/builds/:runId/heal` | `{ autoReaudit? }` | Auto-corrección (interna) |

## 6B. QA entrante (Hades → Epsilon)

| Método | Ruta | Body | Descripción |
|---|---|---|---|
| POST | `/api/qa/intake` | `QaIntakeRequest` | Hades envía su QA |
| GET | `/api/qa/reports` | `?projectId=` | Lista de reportes |
| GET | `/api/qa/reports/:id` | — | Detalle |
| POST | `/api/qa/reports/:id/approve` | — | Aprobar |
| POST | `/api/qa/reports/:id/reject` | — | Rechazar |
| POST | `/api/qa/reports/:id/execute` | — | Ejecutar corrección (crea run `heal`; devuelve `runId` + `streamUrl`) |
| POST | `/api/builds/:runId/heal` | `{ autoReaudit? }` | Auto-corrección |
| GET | `/api/builds/:runId/handoff` | — | Handoff de Hades |

## 7. Modelos (hot-swap)

| Método | Ruta | Body | Descripción |
|---|---|---|---|
| GET | `/api/models` | — | Registro (lee de OpenCode, cacheado) |
| POST | `/api/models/refresh` | — | Refresca el registro |
| GET | `/api/roles` | — | `RoleBinding[]` |
| PUT | `/api/roles/:role` | `{ providerId, modelId, agent? }` | Cambia modelo en caliente |
| GET | `/api/opencode/agents` | — | Agentes disponibles |

`PUT /api/roles/:role` → `200 { role, providerId, modelId, appliesTo: "next-turn" }`.

## 8. Códigos de estado

| Código | Uso |
|---|---|
| 200/201 | Éxito |
| 202 | Aceptado (run encolado) |
| 400 | Body inválido (Zod) |
| 404 | Recurso no encontrado |
| 409 | Conflicto de estado (p. ej., plan no aprobado) |
| 422 | Regla de negocio (plan sin aprobar, Hades no configurado) |
| 500 | Error interno |
| 503 | Dependencia no disponible (OpenCode/Hades) |

## 9. Convenciones

- Validación Zod en todo body.
- `traceId` en cada request/response.
- SSE con heartbeat 15s, `X-Accel-Buffering: no`, campo `id: <seq>` y reanudación automática por `Last-Event-ID` (ADR-0015).
- Sin secretos en respuestas (Ley 1).

---
[← Base de datos](18-DATABASE-SCHEMA.md) · [Índice](../README.md) · [Siguiente: Observabilidad →](20-OBSERVABILIDAD-Y-ERRORES.md)
