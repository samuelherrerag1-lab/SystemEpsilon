# 04 — OpenCode Driver

> Adaptador de los puertos de agente (`ModelCatalogPort` / `PlanningAgentPort` / `ExecutionAgentPort`). Es el **corazón ejecutor** de Epsilon y el componente de mayor riesgo técnico. Su referencia directa y ya probada es `SystemHades/packages/engine-core/healer.ts:160-237`.
>
> **Actualización importante:** existe un transporte más potente (servidor + SDK) con hot-swap de modelo, permisos interactivos y salida estructurada. Ver [14 — Transporte OpenCode](14-TRANSPORTE-OPENCODE.md).

## 1. Realidad del CLI (verificado en este equipo)

| Brief original | Realidad CLI v1.18.30 |
|---|---|
| `opencode run --mode plan` | ❌ no existe |
| `opencode run --mode build` | ❌ no existe |
| — | ✅ `opencode run --agent plan` |
| — | ✅ `opencode run --agent build` |
| — | ✅ `--format json` (eventos crudos) |

**Agentes disponibles** (`opencode agent list`): `build (primary)`, `plan (primary)`, `compaction`, `summary`, `title`, `explore (subagent)`, `general (subagent)`.

El agente `plan` tiene `edit: deny` en su política de permisos → **garantía de no-mutación de fábrica**.

## 2. Construcción de comandos

```ts
// Plan (read-only)
opencode run --agent plan --format json --dir "<projectPath>" "<PLAN_PROMPT>"

// Build (muta, en cwd aislado)
opencode run --agent build --format json --dir "<worktreePath>" "<BUILD_PROMPT>"

// Conversación de build en curso (continuar misma sesión)
opencode run --agent build --format json --session "<sessionId>" "<FOLLOW_UP>"
```

Flags relevantes: `--agent`, `--model`, `--format json`, `--dir`, `--session`, `-c/--continue`, `--thinking`, `--auto` (solo si el usuario lo habilita explícitamente), `-f/--file`.

**Agentes personalizados:** el usuario puede crear agentes propios (`opencode agent create`) con system prompt y permisos específicos (p. ej. `epsilon-planner`, `epsilon-builder`). El driver debe aceptar el nombre de agente por configuración, no hardcodear `plan`/`build`.

## 3. Resolución del binario (heredada de `healer.ts:83`)

```ts
resolveOpencodeExe(): string {
  candidatos = [ OPENCODE_BIN, %APPDATA%\npm\...\opencode.exe, %LOCALAPPDATA%\npm\...\opencode.exe, 'opencode' ]
  → primer existente; fallback 'opencode' (PATH)
}
```
Un `GET /api/meta` reporta: binario resuelto, versión (`opencode --version`), agentes disponibles (`opencode agent list`), proveedores (`opencode providers`).

## 4. Esquema de eventos

### Conocido (reconocido por `healer.ts:186-215`)
| `type` / `part.type` | Significado | Render |
|---|---|---|
| `text` | texto del agente | `StreamEvent.type='text'` |
| `reasoning` | razonamiento | `'reasoning'` 💭 |
| `tool` | tool-call (`state.title`, `state.status`) | `'tool'` 🔧 |
| `step_start` | inicio de paso | `'step_start'` ▶️ |
| `step_finish` | fin de paso | `'step_finish'` ⏹️ |

### Fase F0 — por descubrir (obligatorio antes de codificar el parser completo)
Ejecutar corridas reales de humo y capturar **todos** los tipos, incluyendo:
- Eventos de **edición de archivo** y **diffs** (para `file_edit` 📝).
- Uso de tokens / coste.
- Errores y cancelaciones.
- Formato exacto de `part` para cada tipo.

Entregable: `docs/OPENCODE_EVENT_SCHEMA.md` con muestras reales anonimizadas.

## 5. Diseño del adaptador

```ts
export interface CodeAgentPort {
  generatePlan(input: { prompt: string; projectPath: string; model: string; agent?: string }):
    Promise<{ plan: ExecutionPlan; raw: string }>;

  executeBuild(input: { prompt: string; workdir: string; model: string; agent?: string; runId: string }):
    AsyncIterable<StreamEvent>;   // consume y publica en el bus
}
```

Implementación `OpencodeCliAdapter`:
1. `resolveOpencodeExe()` + `buildArgs()`.
2. `spawn(exe, args, { cwd, shell: exe === 'opencode', windowsHide: true, stdio: ['ignore','pipe','pipe'] })`.
3. Buffer por `\n`; `processEvent(line)` con `JSON.parse` protegido (línea no-JSON → log).
4. Normaliza a `StreamEvent` con `seq` incremental y `raw` original.
5. Backpressure y timeout; `tree-kill` (o Windows Job Object) para el árbol de procesos. Nunca matar por nombre.
6. Al cerrar: emite `done` o `error` con código de salida.

**Validaciones:** `ENOENT` del binario → error claro "instala OpenCode CLI o define `OPENCODE_BIN`". `code !== 0` → `error` con stderr capturado.

## 6. Planificación: no-mutación garantizada (defensa en profundidad)

| Capa | Mecanismo |
|---|---|
| 1 | Agente `plan` con `edit: deny` |
| 2 | Hash del árbol (o `git status --porcelain`) antes y después; si cambió → error + rollback |
| 3 | El `generatePlan` nunca recibe permiso de escritura en su prompt |

## 7. Construcción: aislamiento obligatorio

El driver **no** decide el aislamiento: lo exige. Antes de `executeBuild`:
1. `IsolationPort.prepare(projectId)` → worktree (`git`) + snapshot de archivos no rastreados (ignorados) — ver [08](08-SEGURIDAD-Y-AISLAMIENTO.md).
2. El build corre con `--dir <worktree>`.
3. Al terminar: diff capturado, snapshot para rollback, y opción de merge a rama de trabajo.

## 8. Parseo del plan

El prompt de plan **impone** un contrato de salida:
```
Responde SOLO con un bloque ```json
{ "summary": string, "risks": string[], "steps": [{ "title", "description", "filesToTouch": [] }] }
```
Estrategia (`plan-parser.ts`) — **cadena de fallback multicapa** (robustez ante JSON imperfecto):

1. **Nivel 1:** el servidor OpenCode con `format: json_schema` (validación en el motor). Ver [14](14-TRANSPORTE-OPENCODE.md).
2. **Nivel 2:** bloque Markdown delimitado (```` ```json ... ``` ````).
3. **Nivel 3:** saneamiento con **`jsonrepair`** (comas trailing, comillas faltantes) + validación Zod.
4. **Nivel 4:** parser heurístico de Markdown AST (títulos → pasos, `` `rutas` `` → `filesToTouch`).
5. **Nivel 5:** error tipado `PLAN_VALIDATION_FAILED` conservando `rawMarkdown` editable por el usuario.

Validaciones adicionales al aceptar el plan:
- **Grafo DAG (ADR-0017):** ordenamiento topológico de Kahn → rechazo de ciclos; matriz de conflicto de `filesToTouch` → dependencias implícitas.
- Se persiste `rawMarkdown`; el plan queda editable y requiere `approvedByUser`.

## 9. Manejo de errores y límites

| Caso | Tratamiento |
|---|---|
| Binario ausente | 422 con instrucción de instalación |
| Línea stdout no-JSON | log de debug; no rompe el stream |
| Cierre ≠ 0 | `error` + stderr; run `failed` |
| Timeout de inactividad | config por tipo (`plan` largo / `build` más largo); kill del árbol |
| Bucle de agente (`doom_loop`) | detectar eventos repetidos + límite de pasos; cortar |
| Windows: proceso colgado | `tree-kill` / Windows Job Object (nunca matar por nombre) |
| Corte de conexión SSE del cliente | el run del servidor continúa; el cliente reconecta y pide snapshot |

## 10. Alternativas evaluadas

| Opción | Veredicto |
|---|---|
| `spawn` CLI por run (recomendado) | Simple, probado en Hades, aislable por `cwd` |
| `opencode serve` + HTTP/SDK | Útil para sesiones largas y streaming nativo; evaluar en Nivel 1 (enjambre) |
| `opencode acp` (Agent Client Protocol) | Futuro: integración como cliente ACP nativo |

---
[← Modelos y Agentes](03-MODELOS-Y-AGENTES.md) · [Índice](../README.md) · [Siguiente: Integración Hades →](05-HADES-INTEGRACION.md)
