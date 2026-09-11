# 00 — Visión

## 1. Problema

Los asistentes de código actuales reciben prompts ambiguos y los ejecutan directamente. El resultado:
- El modelo adivina requisitos que nunca se aclararon.
- El "plan" y la "ejecución" ocurren en el mismo turno, sin punto de control humano.
- No existe una verificación independiente de que lo planeado se cumplió.
- Se acumulan iteraciones fantasma que consumen cuota y ensucian el repositorio.

## 2. Visión

SystemEpsilon es una **Consola de Dirección de Software**: el usuario piensa en lenguaje natural y de producto; Epsilon convierte eso en una cadena verificable de artefactos.

```
Idea humana ──▶ Especificación formal ──▶ Plan editable ──▶ Build aislado ──▶ Certificación
   (tú)            (Arquitecto IA)          (OpenCode plan)    (OpenCode build)     (Hades)
```

**Promesa:** separación estricta de planos. Cada artefacto es explícito, revisable y persistente. Nada se ejecuta sin aprobación humana y nada se cierra sin certificación independiente.

## 3. Principios rectores

> Ley suprema: **SystemEpsilon es totalmente gratuito y keyless; todo acceso a modelos pasa por OpenCode, única superficie que puede usar APIs de pago.** Ver [CONSTITUCIÓN](CONSTITUCION.md).

| # | Principio | Consecuencia práctica |
|---|---|---|
| P0 | **Gratuidad y keyless (Ley 1)** | Epsilon no almacena claves; delega modelos a OpenCode |
| P1 | **Separación cognitivo / ejecutor** | El Arquitecto nunca toca código; el Builder nunca decide alcance |
| P2 | **Artefactos como contrato** | Spec, Plan, Evento y Resultado son tipos Zod validados, no texto libre |
| P3 | **Aprobación humana en las costuras** | Botones explícitos entre spec→plan→build |
| P4 | **Aislamiento por defecto** | Todo build ocurre en worktree + snapshot; jamás sobre `main` sucio |
| P5 | **Certificación independiente** | Hades (runtime/UX) audita; el score decide si se cierra o se corrige |
| P6 | **Local-first y $0-marginal** | Tiers gratuitos y modelos locales; sin coste por asiento |
| P7 | **Extensible por diseño** | Agentes, proveedores, skills y compuertas son plugins tras puertos |
| P8 | **Observabilidad total** | Streaming en vivo de pensamiento, tools y diffs; trazas persistidas |
| P9 | **Reversibilidad** | Todo cambio es revertible (git + snapshot + backups) |
| P10 | **Honestidad técnica** | Si no se pudo certificar, se declara; nunca se simula éxito |

## 4. Actores

| Actor | Rol |
|---|---|
| **Usuario (Sam)** | Visión de producto, aprueba plan, decide alcance |
| **Arquitecto (Capa 1)** | Entrevista, resuelve ambigüedad, emite Spec formal |
| **Planner (OpenCode `plan`)** | Investiga el repo, diseña estrategia, propone plan por fases |
| **Builder (OpenCode `build`)** | Aplica cambios en aislamiento |
| **Certificador (Hades)** | Enjambre de usuarios sintéticos; Health Score |
| **Conductor (SystemEpsilon)** | Orquesta todo el ciclo, mantiene el estado y las costuras |

## 5. Métricas de éxito

| Métrica | Objetivo |
|---|---|
| Specs que pasan a plan sin re-entrevista | ≥ 80% |
| Planes que el usuario edita antes de ejecutar | registrado (no penalizado) |
| Builds que compilan/testean tras ejecución | ≥ 90% |
| Builds certificados por Hades con score ≥ umbral al primer intento | ≥ 70% (a mejorar con el bucle) |
| Iteraciones de auto-corrección hasta certificar | ≤ 3 |
| Fuga de metadatos sensibles al LLM | 0 (redacción obligatoria) |
| Cortes de stream no recuperados en Windows | 0 |

## 6. No-objetivos (alcance negativo explícito)

- ❌ No es un IDE (se apoya en OpenCode y el editor del usuario).
- ❌ No es un SaaS multi-tenant en el MVP (uso personal/local-first).
- ❌ No reemplaza a Hades: lo consume como compuerta.
- ❌ No ejecuta builds concurrentes sobre el mismo repositorio en el MVP.
- ❌ No entrena modelos ni recolecta datos de terceros.

## 7. Diferenciador

La mayoría de herramientas "AI coding" optimizan la **velocidad de generar código**. SystemEpsilon optimiza la **trazabilidad de la decisión y la certeza de la entrega**: entrevista → contrato → plan aprobado → build aislado → certificación. Es un *tech lead* artificial, no un autocompletado más rápido.

---
[← Índice](../README.md) · [Siguiente: Arquitectura →](01-ARQUITECTURA.md)
