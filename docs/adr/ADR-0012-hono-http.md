# ADR-0012 — Servidor HTTP con Hono (reemplaza Express)

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode + Antigravity |
| **Fuente** | `docs/21` §3 |

## Contexto

El plan inicial usaba Express 5 por paridad con SystemHades. El análisis de robustez propone **Hono** (`@hono/node-server`, `streamSSE()`, `@hono/zod-validator`): más rápido, TypeScript de extremo a extremo y SSE declarativo.

## Decisión

Usar **Hono** para `epsilon-api`:
- `streamSSE()` para los streams de entrevista, build y certificación.
- `@hono/zod-validator` como única validación de fronteras (Ley 4).
- Sigue siendo un **adaptador** de la capa hexagonal: el dominio no conoce Hono.

## Consecuencias

- ✅ Tipado end-to-end, SSE nativo y menor superficie de código.
- ✅ Validación Zod integrada en el middleware.
- ✅ Consistente con `Cerebro-de-Agentes` (Hono).
- ⚠️ Los patrones SSE de SystemHades (Express) pasan a ser referencia conceptual, no código a copiar.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Express 5 | Callbacks antiguos; SSE manual |
| Fastify | Válido, pero Hono es más liviano y TS-first |

---
[Índice](../../README.md) · [Siguiente ADR →](ADR-0013-drizzle-orm.md)
