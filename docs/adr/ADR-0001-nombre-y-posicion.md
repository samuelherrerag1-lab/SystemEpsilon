# ADR-0001 — Nombre `SystemEpsilon` y proyecto independiente

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam + OpenCode |
| **Reemplaza a** | — |

## Contexto

El brief original llamó al sistema `conductor-studio`. El ecosistema del usuario ya usa un prefijo `System*` (`SystemHades`, `SystemZeus`) y una convención de carpetas `Mayusculas-Hipen`.

## Decisión

1. El proyecto se llama **SystemEpsilon** (codename `epsilon`), manteniendo la familia `System*`.
2. Es un **monorepo independiente** en `C:\Users\USUARIO\Documents\Samuel\SystemEpsilon`, no un módulo dentro de SystemHades.

## Consecuencias

-✅ Coherencia de nomenclatura con el ecosistema.
- ✅ Separación de ciclos de vida: Epsilon y Hades evolucionan por separado.
- ✅ Repo liviano (Hades queda como servicio externo, ver ADR-0002).
- ⚠️ Requiere arrancar dos servicios; se mitiga con el modo sidecar.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| `conductor-studio` | Rompe la convención de familia; "conductor" ya es un rol interno |
| `SystemConductor` | Válido, pero el usuario eligió explícitamente `SystemEpsilon` |
| Módulo dentro de Hades | Acopla dos productos; empeora el peso del repo |

---
[Índice](../../README.md) · [Siguiente ADR →](ADR-0002-hades-servicio-externo.md)
