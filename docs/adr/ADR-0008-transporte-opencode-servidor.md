# ADR-0008 — Transporte OpenCode: servidor/SDK primario con fallback CLI

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

OpenCode ofrece (1) CLI por corrida y (2) un **servidor headless con OpenAPI 3.1** (`opencode serve`) más la SDK `@opencode-ai/sdk`. El requisito de **hot-swap de modelo inmediato** y una ejecución observable con diffs, permisos y sesiones continuas favorece al servidor. El CLI ya está probado en Hades y es un buen fallback.

## Decisión

- **Transporte primario:** servidor OpenCode + SDK/HTTP (`OpenCodeServerAdapter`).
  - Hot-swap por mensaje (campo `model`), SSE de eventos, diffs (`/session/:id/diff`), todos, abort/revert, permisos interactivos, **salida estructurada** (`json_schema`).
- **Transporte de respaldo:** CLI (`OpencodeCliAdapter`), probado en Hades.
- Ambos implementan `CodeAgentPort` (seam real, dos adaptadores).
- Selección por `OPENCODE_TRANSPORT=server|cli|auto` (default `auto`).
- Gestión de procesos: Epsilon solo termina los PID que lanzó (nunca por nombre).

## Consecuencias

- ✅ Hot-swap inmediato nativo (resuelve el requisito crítico del usuario).
- ✅ Plan parsing determinista vía structured output (reduce alucinación).
- ✅ La UI obtiene diffs y progreso reales.
- ✅ Permisos visibles para el humano (Ley 7).
- ⚠️ Mayor complejidad: ciclo de vida del servidor, puertos, health, reconexión.
- ⚠️ Requiere validar el esquema de eventos real en F0.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Solo CLI | Sin hot-swap por sesión ni permisos/diffs nativos |
| Solo servidor | Si el server no arranca, se pierde la capacidad; el CLI es una red de seguridad barata |
| SDK v2 embebido | Beta; se evalúa a futuro |

---
[← ADR-0007](ADR-0007-gratuidad-y-keyless.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0009-agentes-propios.md)
