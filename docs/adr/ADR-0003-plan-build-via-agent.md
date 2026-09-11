# ADR-0003 — Plan/Build vía `--agent`, no `--mode`

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

El brief original especificaba `opencode run --mode plan` y `opencode run --mode build`. Al verificar el CLI instalado (v1.18.30) con `opencode run --help`, se comprobó que **`--mode` no existe**.

## Evidencia

```
$ opencode agent list
build (primary)
compaction (primary)
explore (subagent)
general (subagent)
plan (primary)
summary (primary)
title (primary)

$ opencode run --help
  --agent  agent to use
  --format format: default | json
```

El agente `plan` declara `edit: deny` en su política, garantizando no-mutación.

## Decisión

Invocar a OpenCode mediante **agentes**:

```bash
opencode run --agent plan  --format json --dir <ruta> "<prompt>"
opencode run --agent build --format json --dir <ruta> "<prompt>"
```

El nombre del agente es configurable por `RoleBinding.agent` (permite agentes nativos o personalizados).

## Consecuencias

- ✅ Comandos que funcionan con el CLI real.
- ✅ El aislamiento de plan viene de fábrica (`edit: deny`).
- ✅ `--format json` habilita el streaming estructurado ya parseado en `SystemHades/healer.ts`.
- ⚠️ El esquema exacto de eventos debe descubrirse en F0.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| `--mode plan/build` | No existe; el comando fallaría |
| Prompt que "se porte bien" como plan | Sin garantía de no-mutación |
| `opencode serve` + HTTP | Evaluable en Nivel 1; más infraestructura para el MVP |

---
[← ADR-0002](ADR-0002-hades-servicio-externo.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0004-postgres-persistencia.md)
