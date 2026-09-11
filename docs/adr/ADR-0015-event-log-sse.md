# ADR-0015 — Event log append-only y reanudación SSE por `Last-Event-ID`

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode + Antigravity |
| **Fuente** | `docs/21` §2.3 y §4.4 |

## Contexto

El plan emitía eventos por `EventEmitter` en memoria y persistía en paralelo. Si el servidor se reiniciaba a mitad de un build, se perdían eventos y se corrompía la secuencia `seq`. Además, la reanudación usaba un parámetro custom `?since=<seq>` en lugar del estándar SSE.

## Decisión

1. **Append-only event log:** cada `StreamEvent` se escribe **primero** en `stream_events` con un `seq` monotónico garantizado por una **secuencia de Postgres**; después se notifica a los suscriptores (in-memory sincronizado o `pg_notify`). Si el proceso cae, los eventos ya están persistidos.
2. **Reanudación estándar:** cada evento SSE incluye `id: <seq>`. Al reconectar, el navegador envía `Last-Event-ID`; el servidor reproduce desde ahí. Se elimina la lógica custom en el cliente.

## Consecuencias

- ✅ Cero pérdida de eventos ante reinicio o latencia.
- ✅ Reanudación sin lógica cliente propietaria (interoperable con `EventSource`).
- ✅ `stream_events` pasa a ser fuente de recuperación (retención configurable).
- ⚠️ Requiere índices y política de retención; escritura adicional por evento.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Solo memoria | Pérdida de eventos; secuencia corrupta |
| `?since=` custom | Fuera de estándar; requiere lógica de cliente |
| Redis Streams | Dependencia extra; Postgres ya está |

---
[← ADR-0014](ADR-0014-pnpm-turborepo.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0016-puertos-segregados.md)
