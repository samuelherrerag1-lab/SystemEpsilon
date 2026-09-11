---
name: build-isolation
description: Reglas de aislamiento del builder. Úsala siempre antes de modificar archivos durante un build.
---

# build-isolation

## Reglas

1. Trabaja **solo** dentro del directorio de trabajo asignado (worktree).
2. Nunca modifiques `.git` ni archivos fuera del root.
3. Nunca ejecutes comandos destructivos (`rm -rf`, `git push --force`, `sudo`).
4. Aplica el plan **paso a paso**; no amplíes alcance ni inventes pasos.
5. Reporta bloqueos en lugar de improvisar.
6. Mantén las convenciones del repositorio (estilo, imports, tests).

## Fuera de alcance
- Cambios que no estén en el plan aprobado.
- Instalaciones de dependencias no declaradas en el plan.
