# ADR-0018 — Epsilon es dueño de la construcción; Hades se desacopla y se invierte

| Campo | Valor |
|---|---|
| **Estado** | Aceptado |
| **Fecha** | 2026-09-11 |
| **Decisores** | Sam |
| **Reemplaza parcialmente** | ADR-0002 (relación con Hades) |

## Contexto

En el diseño inicial, Hades era la compuerta de calidad que Epsilon **invocaba y esperaba** (`Epsilon → Hades`), y Epsilon delegaba en Hades parte del ciclo de construcción/auto-corrección. El usuario precisa:

1. Epsilon debe **funcionar solo**: ya posee las herramientas de construcción de OpenCode (plan/build).
2. La parte de **construcción es responsabilidad exclusiva de Epsilon**; Hades debe desacoplarse.
3. Hades se deja **para el final**.
4. Cuando se conecte, la relación se **invierte**: Hades produce su QA y lo **envía a Epsilon**. Desde Epsilon, el humano **revisa el QA, aprueba y ordena ejecutar**, y **visualiza** lo que se hace.

## Decisión

1. **Epsilon es dueño del plano de construcción** de extremo a extremo (plan → build → verificación → (futuro) corrección), apoyándose en OpenCode.
2. La compuerta de calidad **por defecto es interna**: `InternalVerificationGate` ejecuta `typecheck`/`test`/`build` en el aislamiento y produce un `QualityGateResult`. **No requiere Hades.**
3. **Hades se desacopla y se difiere.** No es dependencia de arranque ni del flujo por defecto.
4. La futura integración es **entrante y asíncrona**: Hades envía su QA a Epsilon vía `POST /api/qa/intake`; Epsilon lo persiste como `QaReport` (revisión), y el humano **aprueba/rechaza**; la **ejecución** de correcciones la realiza Epsilon con OpenCode.
5. Hades **nunca orquesta**: no lanza builds ni dispone de Epsilon.

## Flujo (nuevo)

```
Modo autónomo:
  Architect → Plan → Build (OpenCode) → Verify interna (typecheck/test/build) → ✅

Modo con Hades (futuro):
  Hades audita por su cuenta ──POST /api/qa/intake──▶ Epsilon (QaReport: pending_review)
      └─ humano revisa en Epsilon ──▶ aprobar ──▶ Epsilon ejecuta build/corrección (OpenCode)
                                        └─▶ visualización en el dashboard
```

## Consecuencias

- ✅ Epsilon es autónomo y usable sin Hades (Ley 1: keyless, sin dependencias externas).
- ✅ Separación de responsabilidades nítida: construir = Epsilon; auditar = Hades (opcional).
- ✅ El humano conserva el control (revisar/aprobar).
- ⚠️ Se reescribe `docs/05` (rol de Hades) y se ajusta `QualityGatePort` (interno por defecto).
- ⚠️ `@epsilon/hades` pasa de "gate activo" a "cliente/adaptador de intake" (se conserva para el futuro).
- ⚠️ El bucle de auto-corrección (F6) se define como interno de Epsilon; Hades, si aparece, solo aporta los hallazgos iniciales.

## Alternativas consideradas

| Alternativa | Por qué no |
|---|---|
| Mantener a Hades como gate obligatorio | Rompe la autonomía; acopla dos ciclos de vida |
| Hades como orquestador | Invierte la responsabilidad; Epsilon debe construir |
| Eliminar Hades del proyecto | Se quiere conservar la opción de revisión de QA externa |

---
[← ADR-0017](ADR-0017-dag-de-plan.md) · [Índice](../../README.md)
