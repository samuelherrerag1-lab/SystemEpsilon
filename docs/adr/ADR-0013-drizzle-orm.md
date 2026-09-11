# ADR-0013 — Persistencia con Drizzle ORM

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode + Antigravity |
| **Fuente** | `docs/21` §3 |

## Contexto

El plan usaba `pg` con SQL plano. Eso no ofrece seguridad de tipos en compilación y aumenta el riesgo de errores de esquema.

## Decisión

Usar **Drizzle ORM** sobre Postgres:
- Esquema tipado y consultas type-safe sin la pesadez de Prisma.
- Migraciones versionadas.
- `jsonb` tipado, compatible con los esquemas Zod.
- Se mantiene `embedded-postgres` como fallback keyless (Ley 1).

## Consecuencias

- ✅ Errores de esquema detectados en compilación.
- ✅ Migraciones reproducibles.
- ✅ `jsonb` tipado alineado con `@epsilon/contracts`.
- ⚠️ Dependencia adicional; se encapsula en `@epsilon/persistence` (adaptador).

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| `pg` + SQL plano | Sin type-safety; propenso a errores |
| Prisma | Pesado; su motor binario choca con el enfoque local-first |
| Kysely | Válido; Drizzle ofrece mejor integración `jsonb`/Zod |

---
[← ADR-0012](ADR-0012-hono-http.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0014-pnpm-turborepo.md)
