# ADR-0002 — Hades como servicio externo tras capa anticorrupción

> **Parcialmente reemplazado por [ADR-0018](ADR-0018-epsilon-construye-hades-entrante.md):** Hades deja de ser la compuerta activa que Epsilon invoca. Epsilon es dueño de la construcción (verificación interna por defecto); Hades pasa a ser una fuente de **QA entrante y opcional**. Se conserva el principio de no absorber su código (servicio externo + ACL).

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

SystemHades (`swarm-qa-studio`) ya existe, funciona y es la compuerta de calidad deseada. La pregunta es si **absorber** su código dentro de Epsilon o **consumirlo como servicio externo**. El usuario expresó preocupación por que el proyecto se vuelva demasiado pesado.

## Decisión

Consumir Hades como **servicio externo** (`http://localhost:8787`) a través de una **capa anticorrupción** (`packages/hades-sdk`). No se importa ni copia su código de ejecución. Se ofrece un **modo sidecar** opcional (`HADES_MANAGED=true`) para que Epsilon arranque/detenga Hades como proceso hijo.

## Justificación

- Hades arrastra Playwright, Midscene, enjambre, motor Postgres embebido y su propia UI: absorberlo haría a Epsilon pesado y acoplado.
- Dos productos con ciclos de vida distintos = dos repos, dos responsabilidades.
- La ACL aísla a Epsilon de los cambios internos de Hades.
- La integración por HTTP ya es suficiente (endpoints de runs, SSE, handoff, heal).

## Consecuencias

- ✅ Epsilon permanece liviano y enfocado.
- ✅ Hades evoluciona sin romper a Epsilon (si respeta el contrato).
- ✅ Reutilización de valor (Health Score, SwarmTree) sin duplicar lógica.
- ⚠️ Hay que gestionar disponibilidad de Hades → política de "no certificado" honesta.
- ⚠️ Hay que versionar el contrato de integración.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Absorber el código de Hades | Peso, acoplamiento, fusión de ciclos de vida, riesgo de monolito |
| Consumir Hades por iframe | Rompe la experiencia integrada y el diseño |
| Reescribir la compuerta desde cero | Desperdicia un sistema ya probado |

---
[← ADR-0001](ADR-0001-nombre-y-posicion.md) · [Índice](../../README.md) · [Siguiente ADR →](ADR-0003-plan-build-via-agent.md)
