# ADR-0014 — Monorepo con pnpm workspaces + Turborepo

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode + Antigravity |
| **Fuente** | `docs/21` §3 |

## Contexto

El plan usaba npm workspaces. npm permite *phantom dependencies* (importar paquetes no declarados), lo que degrada la integridad del monorepo y contradice la Ley 5 (fronteras estrictas).

## Decisión

Usar **pnpm workspaces** para instalación aislada y estricta, y **Turborepo** para pipelines con caché determinista (`typecheck`, `test`, `build`). Es el mismo stack de `Cerebro-de-Agentes`.

## Consecuencias

- ✅ Sin phantom dependencies → fronteras reales.
- ✅ Caché de tareas (más rápido en iteración).
- ✅ Consistencia con el ecosistema.
- ⚠️ Requiere `pnpm` instalado (si no está, se documenta su instalación).

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| npm workspaces | Phantom dependencies; sin caché de pipelines |
| yarn | Sin ventaja clara frente a pnpm |
| Nx | Más pesado para el tamaño del proyecto |

---
[← ADR-0013](ADR-0013-drizzle-orm.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0015-event-log-sse.md)
