# OPENCODE_F0_PROBE — Evidencia de F0

> Resultados de la sonda controlada del ejecutor OpenCode (11-sep-2026). Sin arrancar ni terminar procesos ajenos.

## 1. CLI

- Binario: `C:\Users\USUARIO\AppData\Roaming\npm\opencode.cmd` (shim; `opencode` es `opencode.ps1`).
- Versión: `1.18.30`.
- `--agent` y `--format json` disponibles. **No** existe `--mode`.

## 2. Agentes `epsilon-*` (config propia)

Con `OPENCODE_CONFIG_DIR=C:\Users\USUARIO\Documents\Samuel\SystemEpsilon\.opencode`, `opencode agent list` reconoce:

| Agente | Modo |
|---|---|
| `epsilon-architect` | primary |
| `epsilon-builder` | primary |
| `epsilon-planner` | primary |
| `epsilon-integrator` | subagent |

Más los nativos: `build`, `plan`, `general`, `explore`, `compaction`, `summary`, `title`.

**Conclusión:** el mecanismo `OPENCODE_CONFIG_DIR` es válido y aísla los agentes de Epsilon del proyecto objetivo.

## 3. Servidor

- No hay servidor escuchando en `http://127.0.0.1:4096` durante la sonda → Epsilon usa **CLI como fallback**.

## 4. Corrida real de `opencode run` (bloqueada por créditos)

```
opencode run --agent epsilon-architect --format json --dir <tmp> "Responde unicamente con la palabra OK"
```

Salida (1 línea):

```json
{ "type": "error", "timestamp": ..., "sessionID": "ses_...",
  "error": { "name": "APIError", "data": {
    "message": "You're out of credits — this request needs $0.0091 ...",
    "statusCode": 402, "isRetryable": false,
    "metadata": { "url": "https://api.orcarouter.ai/v1/chat/completions" } } } }
```

**Diagnóstico:** el modelo por defecto de OpenCode está enroutado por **OrcaRouter** y **sin créditos**. La corrida no llegó a producir eventos de texto.

## 5. Implicaciones para Epsilon

1. **Selección de modelo es obligatoria** (hot-swap): hay que fijar un modelo **gratuito** para las corridas reales.
2. **Ley 1 se mantiene**: Epsilon no añade créditos ni claves; solo selecciona un `provider/model` ya disponible en OpenCode.
3. **Normalizador de errores** actualizado para leer `error.data.message` (antes solo leía `part.text`).
4. El **fallback determinista** del Arquitecto evita que un problema de créditos deje el sistema inutilizable.

## 6. Acción recomendada (usuario, en OpenCode)

Configurar un modelo gratuito/local en OpenCode y seleccionarlo en Epsilon (`PUT /api/roles/:role` o vía config):

- **Ollama local** (100% keyless): `ollama/<modelo>`.
- **OpenCode Zen / Go / TokenRouter free**: según lo que el usuario tenga autenticado.
- Verificar disponibilidad con `opencode models` y autenticación con `opencode auth list`.

## 7. Estado de F0

| Ítem | Estado |
|---|---|
| Detección de agentes `epsilon-*` | ✅ verificado |
| Servidor headless | · no activo (se usa CLI) |
| Esquema de eventos (texto/reasoning/tool) | · pendiente de una corrida con modelo gratuito |
| Esquema de evento `error` | ✅ capturado |
| Hot-swap por turno | · pendiente (requiere modelo disponible) |

---
[Índice](../README.md)
