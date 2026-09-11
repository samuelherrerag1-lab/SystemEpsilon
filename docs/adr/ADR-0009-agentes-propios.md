# ADR-0009 — Agentes OpenCode propios basados en los nativos

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

Los agentes nativos `plan` (con `edit: deny`) y `build` son muy potentes. El usuario pidió agentes propios **basados en los nativos**, y se requiere poder cambiar el modelo en caliente sin editar agentes.

## Decisión

- Crear agentes propios en `.opencode/agents/` — `epsilon-architect`, `epsilon-planner`, `epsilon-builder`, `epsilon-integrator` — con system prompt y permisos especializados, heredando el comportamiento de los nativos.
- **No fijar `model` en el agente**: el modelo se inyecta por turno desde `RoleBinding` (hot-swap).
- Versionar skills en `.opencode/skills/<name>/SKILL.md`.
- Validar contra `https://opencode.ai/config.json` en F0.

## Consecuencias

- ✅ Control explícito de permisos (planner sin edición; builder restringido).
- ✅ Reglas del equipo versionadas en git.
- ✅ Hot-swap sin tocar archivos de agente.
- ⚠️ Hay que mantener paridad con los nativos cuando OpenCode evolucione.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Usar solo nativos | Menos control de prompt/permisos y de contrato de salida |
| Un agente monolítico | Rompe la separación de planos (Ley 2) y el hot-swap por rol |
| Config JSON anidada | Menos legible/versionable que archivos markdown |

---
[← ADR-0008](ADR-0008-transporte-opencode-servidor.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0010-arquitecto-via-opencode.md)
