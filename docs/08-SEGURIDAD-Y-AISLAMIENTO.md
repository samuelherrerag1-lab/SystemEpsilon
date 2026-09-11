# 08 — Seguridad y aislamiento

> Principio P4/P9: todo build es aislado y reversible. Decisión: **git worktree + snapshot de archivos** (ambos), porque un repositorio git puede tener archivos ignorados que igual deben protegerse. Ver [ADR-0005](adr/ADR-0005-aislamiento-build.md).

## 1. Modelo de amenazas (resumen)

| Amenaza | Vector | Mitigación |
|---|---|---|
| Build rompe el repo | Cambios del agente | Worktree aislado + snapshot + rollback |
| Pérdida de archivos ignorados | `.gitignore` (env, datos) | Snapshot de archivos no rastreados |
| Path traversal | Rutas en parches/build | Guarda `path.relative` → rechaza `..` |
| Fuga de secretos al LLM | Prompt con contenido de repo | Redacción previa (`.env*`, claves) |
| Comandos destructivos | Agente ejecuta shell | Política de permisos + allowlist/denylist |
| Ejecución recursiva | Target = el propio Epsilon | Self-hosting guard |
| Prompt borroso ejecutado | Falta de spec/plan | Puertas de aprobación obligatorias |
| Bucle infinito | Auto-corrección | Máx. intentos + corte por estancamiento |

## 2. Estrategia de aislamiento (dos capas)

### Capa A — git worktree (si el proyecto es repo git)
```bash
git worktree add ".epsilon/worktrees/<runId>" -b "epsilon/<runId>" <baseRef>
git worktree prune   # limpieza defensiva previa
```
- **Candado por proyecto:** antes de crear/eliminar worktrees se toma un **Postgres advisory lock** (`pg_try_advisory_lock(hashtext(:projectId))`) para evitar corrupción del índice git (`index.lock`) o `EBUSY` en Windows (antivirus, indexadores, file watchers de Vite/TS).
- **Limpieza endurecida (Windows):** al descartar un run se ejecuta `git worktree remove --force` + `git branch -D` + `git worktree prune`, envuelto en **reintentos con backoff** (`retryWithBackoff`) para tolerar `EBUSY/EPERM`.
- **Reintentos con backoff exponencial** al borrar worktrees/snapshots; desconectar observadores de archivos antes de eliminar.
- El build corre en el worktree (`--dir`), nunca en el working tree del usuario.
- Al terminar: diff, y opción de merge a una rama de trabajo o descarte.
- Reversibilidad total: eliminar el worktree no toca el árbol principal.

### Capa B — snapshot de archivos (siempre, git o no)
- Antes del build se copia el estado de los directorios relevantes a `.epsilon/snapshots/<runId>/` (incluye archivos ignorados).
- Excluye `node_modules`, `.git`, `dist`, `build`, caches (ignore-list).
- Permite rollback incluso sin git o ante archivos ignorados.

**Modos:** `ISOLATION_MODE = git-worktree | snapshot | git-worktree+snapshot` (default el tercero si es repo git).

## 3. Rollback

1. Si el build falla en fase de aplicación o el usuario descarta → restaurar snapshot y eliminar worktree.
2. Backups por archivo antes de sobrescribir (patrón `healer.ts:302-335`: `.bak` + restauración best-effort en error).
3. Registro de todo archivo tocado en `agent_runs.modifiedFiles`.

## 4. Path traversal (heredado y probado)

```ts
const target = path.resolve(root, file.path);
const rel = path.relative(root, target);
if (rel.startsWith('..') || path.isAbsolute(rel)) throw new Error('Ruta fuera del proyecto');
```
Aplica a: parches de build, lectura de handoff, doc-sync, cualquier ruta que venga de un modelo o de Hades.

## 5. Redacción de secretos

- Antes de enviar cualquier contenido a un LLM: excluir `.env*`, `*.pem`, `*.key`, credenciales, y redactar patrones (`API_KEY=***`, tokens, connection strings).
- `.qa_ignore` / `.epsilonignore` para fixtures deliberados.
- El log persistido nunca guarda secretos en claro.

## 6. Política de permisos y comandos

| Control | Estrategia |
|---|---|
| Agente `plan` | `edit: deny` (no muta) |
| Agente `build` | edición permitida solo dentro del worktree |
| `--auto` de OpenCode | **Desactivado por defecto**; opt-in explícito por sesión, con advertencia |
| Comandos bloqueados | denylist (p. ej. `rm -rf /`, `git push --force`, `DROP DATABASE`, `sudo`) |
| Preferencia | que OpenCode pida permisos o use su config de proyecto |
| Allowlist de rutas | `HADES_ALLOWED_ROOTS` / `EPSILON_ALLOWED_ROOTS` |

## 7. Gobernanza de comandos (patrón Cerebro-de-Agentes)

- Un `governanceGuard` evalúa cada comando antes de ejecutarse; los bloqueados requieren aprobación humana.
- Toda decisión relevante se persiste en `decisions` (memoria del sistema).

## 8. Aislamiento de procesos

- `spawn` con `shell` solo cuando es necesario (Windows + `opencode` en PATH).
- `windowsHide: true`; matar el árbol de procesos con `tree-kill` (o un **Windows Job Object**, que garantiza la destrucción de subprocesos desconectados). **Nunca** matar procesos por nombre.
- Timeouts por tipo de run; kill al exceder.
- Sin `detached` salvo para servicios que deben sobrevivir (con `unref`).

## 9. Auditoría (audit trail)

| Artefacto | Dónde | Retención |
|---|---|---|
| Prompt enviado a cada agente | DB `agent_runs` | configurable |
| Comando exacto ejecutado | `agent_runs` | siempre |
| Diffs | `agent_runs` / `stream_events` | siempre |
| Score y hallazgos | `quality_gates` | siempre |
| Snapshots | `.epsilon/snapshots/<runId>` | hasta descarte |

## 10. Superficie de red

- API y dashboard en `127.0.0.1` por defecto.
- Mutaciones de estado: validar `Origin` (anti-CSWSH) y CSRF token para el dashboard.
- Hades y Epsilon en máquinas distintas → HMAC (`HMAC_SHA256`, `timingSafeEqual`, ventana ±5 min).

## 11. Checklist de release de seguridad

- [ ] `plan` verificado sin mutación (hash antes/después)
- [ ] rollback probado con fallo forzado
- [ ] path traversal bloqueado (test)
- [ ] secretos redactados (test con `.env` fixture)
- [ ] comando destructivo rechazado (test)
- [ ] `--auto` por defecto en off
- [ ] stream SSE sin fugas de procesos hijos

---
[← Frontend](07-FRONTEND-DASHBOARD.md) · [Índice](../README.md) · [Siguiente: Skills →](09-SKILLS-Y-EXTENSIBILIDAD.md)
