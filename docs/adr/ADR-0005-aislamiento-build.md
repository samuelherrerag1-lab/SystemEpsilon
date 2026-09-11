# ADR-0005 — Aislamiento de build: git worktree **y** snapshot

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

El build muta código. Si se ejecuta sobre el working tree del usuario, un fallo puede destruir trabajo. El usuario señaló que **un repo git puede tener archivos ignorados** (`.env`, datos) que git no protege y que igual deben preservarse. El repositorio objetivo se proporcionará más adelante.

## Decisión

Aplicar **dos capas complementarias**:

1. **git worktree** (si el proyecto es repo git): el build corre en `.epsilon/worktrees/<runId>` sobre rama `epsilon/<runId>`; el árbol principal nunca se toca.
2. **snapshot de sistema de archivos** (siempre): copia del estado relevante, **incluyendo archivos ignorados**, en `.epsilon/snapshots/<runId>`.

Modo `git-worktree+snapshot` por defecto cuando es repo git; `snapshot` cuando no lo es.

## Justificación

- git worktree protege lo rastreado y da diffs/merges limpios.
- El snapshot protege lo **no** rastreado, que git no cubre.
- Rollback garantizado en ambos escenarios (con o sin git).

## Consecuencias

- ✅ Reversibilidad total y builds que nunca tocan el árbol principal.
- ✅ Cubre archivos ignorados.
- ⚠️ Coste de espacio de snapshots → ignore-list (`node_modules`, `.git`, `dist`, caches) y poda tras descarte.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Solo worktree | No protege archivos ignorados |
| Solo snapshot | Sin diffs/merges ni reversión semántica de git |
| Build directo + backups por archivo | Menos seguro; el agente ve el árbol real |
| Contenedor Docker | Ideal a futuro como `IsolationPort` adicional; overhead para el MVP |

---
[← ADR-0004](ADR-0004-postgres-persistencia.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0006-swarm-multimodelo.md)
