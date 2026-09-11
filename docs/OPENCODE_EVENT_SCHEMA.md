# OPENCODE_EVENT_SCHEMA — Esquema de eventos de OpenCode

> Capturado de `opencode run --format json` (v1.18.30) y del servidor (`--format json`). Se irá completando con corridas reales.

## 1. Formato

- `opencode run --format json` emite **JSON por línea** (JSONL) a stdout.
- El servidor emite eventos por `GET /event` (SSE).

## 2. Eventos confirmados

### `error` (capturado en F0)

```json
{
  "type": "error",
  "timestamp": 1789151616864,
  "sessionID": "ses_...",
  "error": {
    "name": "APIError",
    "data": {
      "message": "You're out of credits — ...",
      "statusCode": 402,
      "isRetryable": false,
      "metadata": { "url": "https://api.orcarouter.ai/v1/chat/completions" }
    }
  }
}
```

Normalización Epsilon: `StreamEvent { type: 'error', text: error.data.message }`.

## 3. Eventos reconocidos por el adaptador (heredados de Hades)

| `type` / `part.type` | Significado | `StreamEvent.type` |
|---|---|---|
| `text` | texto del agente | `text` |
| `reasoning` | razonamiento | `reasoning` |
| `tool` | tool-call (`part.state.title`, `part.state.status`) | `tool` |
| `step_start` | inicio de paso | `step_start` |
| `step_finish` | fin de paso | `step_finish` |
| `error` | error | `error` |

> Estos tipos provienen de `SystemHades/packages/engine-core/healer.ts` (parseo ya probado). El shape exacto se confirma en la primera corrida exitosa.

## 4. Pendientes de captura (requieren modelo gratuito disponible)

- [ ] `text` / `reasoning`: shape exacto de `part`.
- [ ] `tool`: estructura de `state` (title/status/input) y del diff.
- [ ] Eventos de **edición de archivo** (para `file_edit`) y su diff.
- [ ] Uso de tokens/coste.
- [ ] `server.connected` y eventos del bus en `GET /event`.
- [ ] `GET /session/:id/diff` (formato `FileDiff[]`).
- [ ] Permisos (`POST /session/:id/permissions/:permissionID`).

## 5. Cómo capturar (seguro)

```powershell
# proceso propio; nunca terminar procesos por nombre
opencode run --agent epsilon-architect --format json --dir <proyecto> "<prompt>" > events.jsonl
```

Con `OPENCODE_CONFIG_DIR=<repo>\.opencode` para exponer los agentes `epsilon-*`.

---
[Índice](../README.md) · [Sonda F0](OPENCODE_F0_PROBE.md)
