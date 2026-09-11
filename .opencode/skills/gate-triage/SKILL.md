---
name: gate-triage
description: Interpreta un QualityGateResult y decide reintentar o entregar. Úsala al cerrar un build en el orquestador.
---

# gate-triage

## Política

- `passed=true` → **entregar** (certificado).
- `passed=false` y quedan intentos y el score **mejora** → **reintentar** con el handoff de Hades.
- Score **estancado** o se agotaron los intentos → **detener** y entregar la evidencia al humano.

## Reglas
- Nunca declarar éxito sin `QualityGateResult` (Ley 6 / Ley 8).
- Registrar cada intento para comparar scores.
- Si Hades no está disponible, marcar el build como **"no certificado"**, jamás como completado.

> Implementado en `@epsilon/domain` (`decideGate`).
