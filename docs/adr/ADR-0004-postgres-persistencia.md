# ADR-0004 — Postgres como única fuente de verdad

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

SystemEpsilon debe persistir sesiones de entrevista, specs, planes, runs, eventos, resultados de compuerta y decisiones. Opciones: SQLite (estilo QA-solver), archivos JSON (MVP rápido) o Postgres (patrón Hades).

## Decisión

Usar **Postgres** como única fuente de verdad, con `pg`, migraciones versionadas, `JSONB` para estructuras y `embedded-postgres` como fallback sin Docker (patrón ya probado en SystemHades).

## Justificación

- Consultas relacionales sobre runs/planes/gates (correlaciones, comparativas).
- `JSONB` cubre lo semiestructurado (steps, findings, raw) sin perder tipado.
- Concurrencia futura del enjambre (Nivel 1+) exige una DB real.
- Reutiliza infraestructura y know-how del ecosistema.

## Consecuencias

- ✅ Modelo de datos robusto y consultable.
- ✅ Camino directo a memoria/decisiones del sistema.
- ⚠️ Requiere Postgres corriendo → mitigado con fallback embebido.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| SQLite | Concurrencia limitada; peor para el enjambre futuro |
| Archivos JSON | Sin integridad, sin consultas, riesgo de corrupción |
| Solo memoria | Sin trazabilidad ni reanudación |

---
[← ADR-0003](ADR-0003-plan-build-via-agent.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0005-aislamiento-build.md)
