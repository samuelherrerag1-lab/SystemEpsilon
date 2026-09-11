---
name: diff-review
description: Revisa un diff y produce observaciones estructuradas. Úsala en verificación de cambios antes de certificar.
---

# diff-review

## Salida

Lista de observaciones con esta forma:

```json
{
  "severity": "blocker | high | medium | low",
  "file": "ruta/relativa",
  "line": 42,
  "note": "qué se observa",
  "suggestion": "cambio concreto"
}
```

## Criterios
- ¿El cambio cumple el criterio de aceptación de la spec?
- ¿Rompe contratos existentes (Zod)?
- ¿Introduce secretos o claves? (Ley 1)
- ¿Sale del alcance del plan aprobado?
- ¿Falta prueba o validación?
