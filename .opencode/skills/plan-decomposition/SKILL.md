---
name: plan-decomposition
description: Descompone una spec en un plan de pasos atómicos con filesToTouch y dependsOn. Úsala en el agente planner antes de producir el plan.
---

# plan-decomposition

## Reglas

- Cada paso es verificable e independiente cuando sea posible.
- Declara `filesToTouch` (rutas relativas) para permitir paralelización y evitar solapamiento.
- Declara `dependsOn` cuando un paso requiera otro.
- Prioriza el camino crítico primero.
- La salida es un **objeto JSON conforme al esquema del plan**, no texto libre.

## Contrato de salida

```json
{
  "summary": "string",
  "risks": ["string"],
  "steps": [
    { "title": "string", "description": "string", "filesToTouch": ["ruta"], "dependsOn": ["step-id"] }
  ]
}
```

> El dominio rechazará planes con ciclos o con pasos que compartan archivos sin dependencia explícita (ADR-0017).
