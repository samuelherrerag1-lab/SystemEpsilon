# 20 — Observabilidad, errores y auditoría

## 1. Principios

- **Trazabilidad total:** cada artefacto (spec, plan, run, gate) es correlacionable.
- **Honestidad (Ley 8):** los estados reflejan la realidad; nunca se simula éxito.
- **Keyless (Ley 1):** los logs nunca contienen claves de proveedor.

## 2. Correlación

```
projectId → sessionId → specId → planId → runId → hadesRunId → gateId
```

- `traceId` por petición HTTP; se propaga a los procesos hijos y a Hades.
- `runId` de Epsilon se mapea a `session_id` de OpenCode y a `hadesRunId`.

## 3. Logging estructurado

```json
{ "ts": "...", "level": "info", "service": "epsilon-api", "traceId": "...",
  "runId": "...", "projectId": "...", "event": "build.step_finish", "msg": "..." }
```

- Redacción obligatoria de secretos y `.env*`.
- Nunca loguear el contenido crudo de archivos sensibles.

## 4. Taxonomía de errores

| Código | Significado | Acción |
|---|---|---|
| `INVALID_REQUEST` | Body no válido (Zod) | 400 |
| `OPENCODE_UNAVAILABLE` | Servidor/CLI no responde | 503 + fallback |
| `OPENCODE_BINARY_MISSING` | Binario no encontrado | 422 + instrucción |
| `PLAN_NOT_APPROVED` | Build sin aprobación | 422 |
| `PLAN_VALIDATION_FAILED` | StrucuredOutputError persistente | degradar + revisar |
| `ISOLATION_FAILED` | No se pudo crear worktree/snapshot | 500 + abortar |
| `HADES_UNAVAILABLE` | Compuerta no disponible | run "no certificado" |
| `GATE_NOT_PASSED` | Score < umbral | bucle o entrega con evidencia |
| `GATE_STALLED` | Score no mejora | detener bucle |
| `MODEL_NOT_FOUND` | Modelo inexistente | 422 + sugerir default |
| `PROVIDER_NOT_CONNECTED` | Proveedor caído | 422 + acción |
| `PERMISSION_DENIED` | Permiso denegado por el usuario | abortar paso |
| `AGENT_LOOP` | Bucle detectado | cortar |
| `TIMEOUT` | Excedió tiempo | kill + rollback |

## 5. Métricas (locales, sin telemetría externa)

| Métrica | Fuente |
|---|---|
| Duración por fase (entrevista/plan/build/certificación) | timestamps |
| Intentos de auto-corrección | `quality_gates.attempt` |
| Score inicial vs final | `quality_gates` |
| Archivos modificados por run | `agent_runs.modified_files` |
| Errores por tipo | logs |
| Uso de tokens/coste (si OpenCode lo expone) | eventos |

## 6. Audit trail

| Artefacto | Tabla/almacén | Retención |
|---|---|---|
| Prompts enviados | `agent_runs.prompt` | configurable |
| Eventos de stream | `stream_events` | 30 días (config) |
| Diffs | `agent_runs` / OpenCode `/session/:id/diff` | run |
| Score y hallazgos | `quality_gates` | siempre |
| Decisiones | `decisions` | siempre |
| Snapshots | `.epsilon/snapshots/<runId>` | hasta descarte |

## 7. Panel de observabilidad (UI)

- Estado de dependencias (OpenCode, Hades, Postgres) en la barra inferior.
- Línea de tiempo por run: aislamiento → build → certificación → veredicto.
- Comparativa de intentos de auto-corrección (score por intento).

## 8. Salud y readiness

- `GET /api/health` (Epsilon) y `GET /global/health` (OpenCode) y `GET /api/health` (Hades).
- `/api/meta` agrega el estado de todas las dependencias.
- Watchdog de procesos hijos: detecta cuelgues y mata solo sus PIDs.

## 9. Lección operativa

> Durante la planeación, un comando de limpieza mató por nombre el proceso `opencode` de la sesión del usuario. **Regla:** Epsilon nunca termina procesos por nombre; rastrea y termina únicamente los PID que él mismo lanzó, verificando el puerto/identidad.
>
> **Mecanismo:** para grupos de procesos usar `tree-kill` o un **Windows Job Object** (garantiza destruir subprocesos desconectados que `taskkill` puede dejar vivos). Ver [08](08-SEGURIDAD-Y-AISLAMIENTO.md) §8.

---
[← Referencia API](19-API-REFERENCE.md) · [Índice](../README.md)
