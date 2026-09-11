# 14 — Transporte con OpenCode (CLI vs Servidor/SDK)

> Actualiza y amplía el [04 — OpenCode Driver](04-OPENCODE-DRIVER.md). Decisión en [ADR-0008](adr/ADR-0008-transporte-opencode-servidor.md).

## 1. Dos transportes posibles

| Transporte | Cómo | Ventajas | Límites |
|---|---|---|---|
| **CLI por corrida** | `spawn` de `opencode run --agent ... --format json` | Simple, probado en Hades; no requiere server vivo; aislado por `cwd` | Un proceso por operación; sin estado de sesión salvo `--session`; eventos solo por stdout |
| **Servidor + SDK** | `opencode serve` (OpenAPI 3.1) + `@opencode-ai/sdk` | Sesiones persistentes, **cambio de modelo por turno**, SSE nativo, diffs, todos, abort/revert, permisos interactivos, **structured output** | Requiere un server vivo; más piezas |

## 2. Decisión: servidor/SDK primario, CLI como respaldo

El transporte principal es el **servidor de OpenCode + SDK**, porque resuelve requisitos duros:
- **Hot-swap de modelo** por mensaje (ver [15](15-MODEL-REGISTRY-HOTSWAP.md)).
- **Permisos interactivos** (la Ley 7 aplica también a las acciones del agente).
- **Diff por sesión** y **todos**, que alimentan directamente el Panel 3.
- **Structured output** (`json_schema`) → parseo de planes determinista, sin heurística.
- **Cancelar/revertir** un run desde la UI.

El `OpencodeCliAdapter` queda como **respaldo** cuando el server no puede arrancar, y como implementación alterna del mismo puerto (lo que convierte el seam en real, ver [17](17-MODULARIDAD-Y-FRONTERAS.md)).

Ambos implementan los **puertos segregados** `ModelCatalogPort`/`PlanningAgentPort`/`ExecutionAgentPort` (ADR-0016); la elección es configuración (`OPENCODE_TRANSPORT=server|cli`, default `server`).

## 3. Arranque y ciclo de vida del servidor

```
opencode serve --port <p> --hostname 127.0.0.1 [--cors http://localhost:5174]
```
- Un server por proyecto objetivo, puerto libre asignado por Epsilon; se registra en `agent_runs`.
- Autenticación local opcional: `OPENCODE_SERVER_PASSWORD` (no es clave de pago; ver Ley 1).
- Epsilon gestiona arranque, health (`GET /global/health`), y cierre.
- Alternativa CLI para adjuntarse a un server existente: `opencode run --attach http://localhost:4096`.
- SDK: `createOpencodeClient({ baseUrl })`; o `createOpencode()` si Epsilon debe arrancarlo.

## 4. Mapa de endpoints que usaremos

| Necesidad Epsilon | Endpoint |
|---|---|
| Salud/versión | `GET /global/health` |
| Stream de eventos (SSE) | `GET /global/event` o `GET /event` (primer evento `server.connected`) |
| Config actual | `GET /config` |
| Actualizar config | `PATCH /config` |
| Proveedores y modelos por defecto | `GET /config/providers`, `GET /provider` |
| Autenticación de proveedor (OAuth) | `POST /provider/{id}/oauth/authorize|callback` |
| Agentes disponibles | `GET /agent` |
| Crear/listar sesiones | `POST /session`, `GET /session` |
| Estado de sesiones | `GET /session/status` |
| Enviar prompt (bloqueante) | `POST /session/:id/message` |
| Enviar prompt (async, no espera) | `POST /session/:id/prompt_async` |
| Ejecutar comando/shell | `POST /session/:id/command`, `POST /session/:id/shell` |
| Contexto sin respuesta | `POST /session/:id/message` con `noReply: true` |
| Diff de la sesión | `GET /session/:id/diff` |
| Todos de la sesión | `GET /session/:id/todo` |
| Abortar | `POST /session/:id/abort` |
| Revertir/restaurar | `POST /session/:id/revert`, `/unrevert` |
| Fork de sesión | `POST /session/:id/fork` |
| Responder permisos | `POST /session/:id/permissions/:permissionID` `{ response, remember? }` |
| Refrescar proveedor | `POST /instance/dispose` |

## 5. Contrato de objetivo (`ModelRef`)

```ts
interface ModelRef { providerID: string; modelID: string }
// Ejemplo body de POST /session/:id/message
{
  agent?: string,
  model?: ModelRef,          // ← clave del hot-swap por turno
  system?: string,
  tools?: Record<string, boolean>,
  parts: [{ type: 'text', text: string }],
  format?: { type: 'json_schema', schema: object, retryCount?: number }
}
```

## 6. Structured output para el Plan

En lugar de pedir "responde con un bloque JSON" (frágil), se solicita salida estructurada:

```ts
const result = await client.session.prompt({
  path: { id: sessionId },
  body: {
    agent: 'epsilon-planner',
    model: currentModel,
    parts: [{ type: 'text', text: planPrompt }],
    format: {
      type: 'json_schema',
      retryCount: 2,
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          risks: { type: 'array', items: { type: 'string' } },
          steps: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                description: { type: 'string' },
                filesToTouch: { type: 'array', items: { type: 'string' } },
              },
              required: ['title', 'description', 'filesToTouch'],
            },
          },
        },
        required: ['summary', 'steps'],
      },
    },
  },
});
// result.data.info.structured_output → validado por el servidor
```

Manejo de error: si `info.error?.name === 'StructuredOutputError'`, se reintenta o se cae al parser heurístico (fallback).

## 7. Eventos y normalización

- `GET /event` entrega SSE con eventos del bus. El primer evento es `server.connected`.
- El `event-normalizer` traduce cada evento a `StreamEvent` (ver [02](02-CONTRATOS-DE-DATOS.md) §5) con `seq`.
- Tipos a reconocer en F0: mensajes/partes (texto, razonamiento, tool), cambios de sesión, errores, y eventos de archivo/diff.
- Los diffs también pueden obtenerse agregados con `GET /session/:id/diff` (útil para el viewer y para el paquete de evidencia de Hades).

## 8. Permisos interactivos (Ley 7)

- Cuando OpenCode solicita un permiso, Epsilon lo recibe por eventos y lo muestra en la UI.
- El usuario responde → `POST /session/:id/permissions/:permissionID` con `{ response: 'allow'|'deny', remember? }`.
- Modo autónomo opcional (`--auto` / política de config) solo si el usuario lo habilita explícitamente (Ley 1 no se ve afectada; es una decisión de seguridad).

## 9. Fallback CLI

Cuando `OPENCODE_TRANSPORT=cli` o el server no arranca:
- `generatePlan` → `opencode run --agent <planner> --format json --dir <path> --model <ref>`.
- `executeBuild` → igual con `<builder>`.
- El parser de plan usa `extractJson` + validación Zod (heurística), ya que el CLI no ofrece `format json_schema` de la misma forma.

## 10. Tareas de F0 (validación en vivo)

- [ ] `opencode serve` en puerto fijo y `GET /global/health`.
- [ ] `GET /config/providers` y `GET /provider` → registry de modelos.
- [ ] `GET /agent` → confirmar agentes personalizados visibles.
- [ ] Stream `GET /event` durante un prompt → capturar tipos reales.
- [ ] `POST /session/:id/message` con `model` cambiado entre turnos → **probar hot-swap**.
- [ ] `format: json_schema` → confirmar `structured_output`.
- [ ] `GET /session/:id/diff`, `/todo`, `abort`, `permissions`.
- Entregable: `docs/OPENCODE_EVENT_SCHEMA.md` + `docs/OPENCODE_SERVER_PROBE.md`.

> Nota operativa: estas pruebas deben correr en un puerto dedicado y **nunca** matar el proceso de OpenCode del usuario; gestionar el server por su PID y puerto propios.

---
[← OpenCode Driver](04-OPENCODE-DRIVER.md) · [Índice](../README.md) · [Siguiente: Hot-swap →](15-MODEL-REGISTRY-HOTSWAP.md)
