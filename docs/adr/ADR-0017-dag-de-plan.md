# ADR-0017 — Validación DAG del plan y paralelización por oleadas

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode + Antigravity |
| **Fuente** | `docs/21` §4.1 |

## Contexto

El `ExecutionPlan` declara `steps[].dependsOn` y `steps[].filesToTouch`, pero nada validaba ciclos ni solapamiento de archivos. Sin esto, el enjambre (F8) podría estancarse o corromper archivos.

## Decisión

Convertir la validación del plan en un **módulo puro de dominio** (`domain/plan-graph`):

1. **Detección de ciclos:** ordenamiento topológico de **Kahn**. Un plan cíclico se rechaza antes de la aprobación humana.
2. **Matriz de conflicto:** `Conflicto(A,B) = filesToTouch(A) ∩ filesToTouch(B) ≠ ∅`. Si dos pasos independientes no comparten archivos → paralelizables; si comparten → se obliga una dependencia implícita (serie).
3. **Wavefront:** agrupar pasos en oleadas por nivel topológico y por disjunción de archivos → entrada al `SwarmPlan`.

## Consecuencias

- ✅ Planes inválidos se detectan en el dominio (testeable, puro).
- ✅ Base determinista para el enjambre (F8) sin rediseño.
- ✅ Evita corrupción por escritura concurrente del mismo archivo.
- ⚠️ El agente planner debe poblar bien `dependsOn`/`filesToTouch`.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Validar solo en runtime | Tarde; plan puede ser cíclico/aprobado |
| Programar todo en serie | Desperdicia el paralelismo del enjambre |
| Sin matriz de conflicto | Riesgo de corrupción de archivos |

---
[← ADR-0016](ADR-0016-puertos-segregados.md) · [Índice](../../README.md)
