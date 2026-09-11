# ADR-0011 — Fronteras modulares y módulos profundos

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |

## Contexto

El usuario exige arquitectura limpia, organizada y **sin monolitos gigantes**. Los sistemas previos del ecosistema reportaron módulos anchos (p. ej. 321/567 líneas) que requirieron trabajo posterior.

## Decisión

1. Monorepo con paquetes como **módulos profundos** (`contracts`, `domain`, `opencode`, `hades`, `isolation`, `persistence`, `api`, `ui`).
2. Regla de dependencia estricta: `infraestructura → aplicación → dominio`; el dominio es puro.
3. Ningún paquete importa internals de otro (solo su entrada pública).
4. Presupuestos: ≤300 líneas/archivo (blando), ≤500 (duro), ≤8 métodos por interfaz, ≤4 parámetros.
5. Los seams solo existen si hay **dos** implementaciones reales (p. ej. `CodeAgentPort` server+cli, `QualityGatePort` Hades+QA-solver).

## Consecuencias

- ✅ Localidad para mantenimiento y testabilidad por interfaz.
- ✅ Evita el crecimiento monolítico.
- ✅ Los adaptadores permiten sustituir OpenCode/Hades sin tocar el dominio.
- ⚠️ Requiere disciplina y lint de fronteras en CI.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Monolito modular en un solo paquete | El usuario lo prohíbe explícitamente (Ley 5) |
| Microservicios | Complejidad operativa innecesaria para local-first |
| Capas por carpeta dentro de un paquete | No impone fronteras verificables |

---
[← ADR-0010](ADR-0010-arquitecto-via-opencode.md) · [Índice](../../README.md)
