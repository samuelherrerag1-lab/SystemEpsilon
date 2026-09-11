# CONSTITUCIÓN DE SYSTÈMEPSILON
**Normas supremas e inviolables.** Ningún documento, ADR o línea de código puede contradecir esta constitución. Ante conflicto, gana la constitución.

> Estado: ratificada el 11 de setiembre de 2026 por Sam.
> Toda excepción requiere un ADR explícito que enmiende esta constitución.

---

## LEY 1 — Gratuidad total y *keyless* (LEY SUPREMA)

**SystemEpsilon es 100% gratuito y no almacena ninguna clave de proveedor de modelo.**

- Epsilon **no guarda** API keys de Zen, Go, TokenRouter, OpenAI, Anthropic ni de ningún proveedor de IA.
- Todo acceso a modelos pasa por **OpenCode**, que es el único componente que gestiona credenciales y conexiones.
- **OpenCode es la única superficie autorizada a usar APIs de pago** (si el usuario las configura dentro de OpenCode). Epsilon permanece ajeno a ese coste: solo consume su CLI/servidor local.
- Modelos locales (Ollama) también son válidos porque son keyless.
- Persistencia, orquestación, UI y compuertas usan solo software gratuito y local.
- La única "credencial" admisible en Epsilon es la contraseña **local** del servidor de OpenCode (`OPENCODE_SERVER_PASSWORD`), que no es una clave de proveedor ni tiene coste.

**Refuerzo:** Hades debe operar en modo **keyless/heurístico** o con modelo local; si Hades requiere una clave VLM de pago, se desactiva esa función y se mantiene la compuerta en modo determinista.

**Vigilancia:** CI + revisión deben fallar si aparece una key de proveedor en el repo, en `.env`, o en el esquema de configuración.

---

## LEY 2 — Separación de planos

El **plano cognitivo** (Arquitecto, Planner) **nunca muta** código. El **plano ejecutor** (Builder) es el único que muta, y solo dentro de un aislamiento.

**Corolario:** el agente de planificación corre con `edit: deny` y su resultado se verifica por hash del árbol.

---

## LEY 3 — Aislamiento y reversibilidad

Todo build ocurre en **worktree git + snapshot de sistema de archivos** (incluye ignorados). Ningún build toca el árbol principal. Todo cambio es revertible.

---

## LEY 4 — Contratos primero

Nada cruza una frontera de proceso sin validarse contra un esquema **Zod**. Existe una única definición por contrato. Prohibido duplicar tipos.

---

## LEY 5 — Sin monolitos

El sistema se compone de **módulos profundos** (interfaz pequeña, implementación rica) con fronteras explícitas. Prohibido: archivos gigantes, módulos que importan internals de otros, dependencias que apunten hacia afuera del dominio.

**Regla de dependencia:** `infraestructura → aplicación → dominio`. El dominio no conoce I/O, red, procesos ni base de datos.

---

## LEY 6 — Certificación independiente

Ninguna tarea se da por concluida sin pasar una **compuerta de calidad**. Por defecto es la **verificación interna** de Epsilon (typecheck/test/build); Hades es una fuente de QA **externa y opcional** (entrante, ADR-0018). El veredicto se persiste con evidencia.

---

## LEY 7 — Aprobación humana en las costuras

Spec → Plan → Build requieren acción explícita del humano. El sistema nunca encadena los tres planos automáticamente sin aprobación.

---

## LEY 8 — Honestidad técnica

Si algo no se pudo verificar, se declara como no verificado. **Prohibido simular éxito.** Un build sin certificación se reporta como "no certificado", no como "completado".

---

## LEY 9 — Local-first y loopback

Por defecto, todos los servicios escuchan en `127.0.0.1`. La exposición a red requiere configuración explícita y, si cruza máquinas, HMAC.

---

## LEY 10 — Extensible por puertos

Proveedores, agentes, compuertas y modos de aislamiento se añaden implementando un puerto existente. Añadir capacidad **no** modifica el dominio.

---

## LEY 11 — Trazabilidad de decisiones

Toda decisión arquitectónica relevante se registra como **ADR** inmutable. Toda decisión de runtime relevante se persiste en la tabla `decisions`.

---

## LEY 12 — El plan es un contrato editable, no una sugerencia

El plan se genera, se muestra, se **edita y se aprueba**. El Builder ejecuta exactamente el plan aprobado. No inventa pasos.

---

## Tabla de cumplimiento

| Ley | Cómo se verifica | Falla si… |
|---|---|---|
| 1 | Escaneo de secretos en CI; esquema de config sin campos de key | Aparece una API key en el repo |
| 2 | Hash del árbol antes/después de plan | El plan muta un archivo |
| 3 | Test de rollback forzado | El build toca el árbol principal |
| 4 | Tests de contrato Zod | Payload no validado cruza una frontera |
| 5 | Reglas de lint de fronteras + tamaño | Un módulo importa internals de otro |
| 6 | `QualityGateResult` obligatorio | Se cierra sin compuerta |
| 7 | Máquina de estados con transiciones humanas | Encadenamiento automático |
| 8 | Revisión de reportes | Se reporta éxito sin verificar |
| 9 | Config de bind por defecto | Bind a `0.0.0.0` sin flag |
| 10 | Revisión de diseño | Añadir un modelo toca el dominio |
| 11 | `docs/adr/` + tabla `decisions` | Cambio sin ADR |
| 12 | `approvedByUser` en el plan | Build sin plan aprobado |

---
[Índice →](../README.md)
