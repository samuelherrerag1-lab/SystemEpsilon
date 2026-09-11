# ADR-0006 — Arquitectura multi-modelo preparada; MVP mono-agente

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

El usuario quiere que, a futuro, Epsilon sea tan robusto que pueda **invocar múltiples OpenCode** con **modelos que no conflictúen** (OpenCode Zen, OpenCode Go, TokenRouter GLM-5.2 Free, Ollama), trabajando como un equipo: más rápido, más robusto. Pero pidió empezar con **un solo agente** (OpenCode Zen free).

## Decisión

Diseñar el núcleo con **puertos que abstraen rol/proveedor/modelo** desde el día uno (`CodeAgentPort`, `RoleBinding`, `ProviderConfig`, `WorkPacket`, `SwarmPlan`), pero **implementar solo el MVP mono-agente (Zen)**. El enjambre es un Nivel posterior (F8) que no requiere reescribir el núcleo.

## Niveles

| Nivel | Descripción | Fase |
|---|---|---|
| 0 | Mono-agente (Zen) | MVP (F0–F6) |
| 1 | Equipo secuencial multi-proveedor | F8 |
| 2 | Enjambre con fan-out/fan-in y worktrees | Post-F8 |

## Reglas de no-conflicto

- Proveedores **disjuntos** para roles concurrentes.
- Backpressure con `EPSILON_MAX_WORKERS`.
- Partición anti-solapamiento por `filesToTouch`.
- Cada worker en su propio worktree; un Integrador hace el merge.

## Consecuencias

- ✅ MVP simple y alcanzable.
- ✅ Escalado sin rediseño (los contratos ya existen).
- ✅ Evita quemar cuota al no paralelizar antes de tiempo.
- ⚠️ Riesgo de sobre-ingeniería → se controla **especificando** `WorkPacket`/`SwarmPlan` pero **no implementándolos** hasta F8.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Construir el enjambre ya | Complejidad prematura; el usuario pidió mono-agente |
| Ignorar el multi-modelo hasta el final | Rediseño caro; los puertos son baratos hoy |
| Un solo proveedor para siempre | Frágil ante rate limits y dependencia |

---
[← ADR-0005](ADR-0005-aislamiento-build.md) · [Índice](../../README.md)
