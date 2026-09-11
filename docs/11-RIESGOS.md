# 11 — Riesgos y mitigaciones

## 1. Registro de riesgos

| # | Riesgo | Prob. | Impacto | Mitigación | Fase |
|---|---|---|---|---|---|
| R1 | El esquema de eventos JSON de OpenCode cambia entre versiones | Media | Alto | Adaptador aislado; F0 documenta; fallback a parseo de texto; pin de versión recomendada | F0/F1 |
| R2 | El agente `plan` muta archivos | Baja | Alto | `edit: deny` + verificación hash/mtime + rollback | F3 |
| R3 | El build rompe el proyecto | Media | Alto | Worktree + snapshot + backups + rollback probado | F4 |
| R4 | Pérdida de archivos ignorados | Media | Medio | Snapshot del FS además de git | F4 |
| R5 | Hades no está disponible | Media | Bajo | **Ya no es dependencia**: la compuerta interna verifica; Hades es opcional/entrante (ADR-0018) | F5 |
| R6 | Cortes de SSE en Windows | Media | Medio | `X-Accel-Buffering: no`, heartbeat, reconexión con backoff, resume por `seq` | F4 |
| R7 | Bucle infinito de auto-corrección | Media | Medio | Máx. intentos + corte por estancamiento + evidencia al humano | F6 |
| R8 | Path traversal / fuga fuera del root | Baja | Alto | Guarda `path.relative` en todos los adaptadores | F3/F4 |
| R9 | Fuga de secretos al LLM | Media | Alto | Redacción + ignore-list antes de enviar | F2 |
| R10 | Consumo excesivo de cuota | Media | Medio | Proveedores disjuntos, backpressure, presupuesto por sesión | F7/F8 |
| R11 | Conflictos entre workers del enjambre | Media | Alto | Partición por `filesToTouch`, worktrees, integrador | F8 |
| R12 | Monolito de orquestación | Media | Medio | Hexagonal + puertos; Hades externo | Todo |
| R13 | Dependencia excesiva de un proveedor free | Alta | Medio | Registro multi-proveedor; conmutación por config | F7/F8 |
| R14 | Prompt borroso llega al build | Baja | Alto | Spec + plan validados por Zod + aprobación humana | F2/F3 |
| R15 | Proceso hijo colgado | Media | Medio | Timeouts + `tree-kill`/Windows Job Objects + watchdog | F1 |
| R16 | Alucinación en el plan | Media | Medio | Plan editable + revisión humana + verificación post-build | F3 |
| R17 | Credenciales/secretos en logs | Baja | Alto | Logger con redacción; nunca persistir secretos en claro | F7 |
| R18 | Recursión al apuntar Epsilon a sí mismo | Baja | Medio | Self-hosting guard (patrón Hades) | F1 |
| R19 | Hades y Epsilon en versiones incompatibles | Baja | Bajo | Contrato de intake versionado + `GET /api/meta` | F9 |
| R20 | Scope creep (enjambre/QA-solver antes de tiempo) | Alta | Medio | Puertas de salida por fase; MVP mono-agente | Todo |
| R21 | Corrupción de índice git / `EBUSY` por concurrencia en Windows | Media | Medio | Postgres advisory lock por proyecto + `git worktree prune` + backoff | F4 |
| R22 | Pérdida/corrupción de eventos por reinicio del server | Media | Medio | Event log append-only con `seq` de Postgres (ADR-0015) | F1 |
| R23 | JSON malformado del modelo (comas trailing, comillas) | Alta | Medio | Cadena de fallback con `jsonrepair` + Zod + parser heurístico | F3 |
| R24 | Procesos zombis en Windows | Media | Medio | `tree-kill` / Windows Job Objects; nunca matar por nombre | F1 |
| R25 | *Phantom dependencies* del monorepo | Media | Medio | pnpm workspaces (ADR-0014) + lint de fronteras | F1 |
| R26 | Plan con ciclos o solapamiento de archivos | Media | Alto | Validación DAG (Kahn) + matriz de conflicto (ADR-0017) | F3 |

## 2. Riesgos de mayor severidad (requieren prueba explícita)

| Riesgo | Prueba obligatoria |
|---|---|
| R2 (plan muta) | Test: hash del árbol antes/después de `generatePlan` |
| R3/R4 (build destructivo) | Test: forzar fallo y verificar rollback de archivos rastreados e ignorados |
| R8 (traversal) | Test: payload con `../../` rechazado |
| R9 (secretos) | Test: `.env` fixture nunca aparece en el prompt enviado |
| R6 (SSE Windows) | Test manual: cortar red y verificar reconexión sin perder eventos |

## 3. Supuestos

- El equipo es Windows; el shell es PowerShell; los procesos hijos pueden requerir `tree-kill` o Job Objects.
- OpenCode CLI ≥ v1.18 permanece disponible y con tiers gratuitos.
- Hades (`swarm-qa-studio`) es **opcional** y puede correr localmente en `:8787` (diferido, F9).
- El usuario aprueba cada plan antes del build (human-in-the-loop).

## 4. Dependencias externas y su caducidad

| Dependencia | Qué pasa si falla | Plan B |
|---|---|---|
| OpenCode CLI | No hay plan/build | Otro runner tras los puertos de agente (p. ej. ACP/SDK) |
| Tier gratuitos (Zen/Go/TokenRouter) | Aumenta coste o se bloquea | Conmutar proveedor; Ollama local para tareas acotadas |
| Hades | No hay QA externo | Epsilon verifica internamente (compuerta por defecto); QA entrante opcional |
| Postgres | No hay persistencia | `embedded-postgres` (patrón Hades) |

---
[← Roadmap](10-ROADMAP-Y-FASES.md) · [Índice](../README.md) · [Siguiente: DevOps →](12-DEVOPS-Y-TESTING.md)
