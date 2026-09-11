---
name: interview-spec
description: Convierte un requerimiento ambiguo en una spec técnica formal. Úsala al inicio de una sesión de arquitectura, cuando el usuario describe una idea sin criterios de aceptación claros.
---

# interview-spec

## Procedimiento

1. Resume lo entendido en una frase y confírmalo con el usuario.
2. Haz **2–3 preguntas incisivas por turno** sobre: alcance, dependencias, persistencia, criterios de aceptación y edge cases.
3. Si detectas ambigüedad, **no avances** a la spec.
4. Cuando esté maduro, emite la spec en un bloque delimitado:

```spec
# Título
## Problema
## Criterios de aceptación (verificables)
## Contratos de datos
## Edge cases
## Fuera de alcance
## Preguntas abiertas
```

## Reglas
- No propones implementación.
- Cada criterio de aceptación debe ser verificable (test, manual, build o Hades).
- Deja `Preguntas abiertas` vacío solo si de verdad no hay ninguna.
