# 09 — Skills y extensibilidad

> Objetivo: que Epsilon no sea rígido. Agentes, proveedores, compuertas y capacidades se añaden **sin tocar el núcleo**, siguiendo los puertos de la arquitectura hexagonal.
>
> Las **definiciones concretas** de agentes y skills (contenido SKILL.md y frontmatter) están en [16 — Agentes y Skills](16-AGENTES-Y-SKILLS.md). Este documento explica el modelo de extensión.

## 1. Skills de OpenCode

OpenCode permite que un agente cargue **skills** (instrucciones especializadas en markdown). Epsilon aprovecha esto para que cada rol del equipo tenga su manual operativo, versionado en el repo.

### Estructura propuesta

```
.opencode/
├── agent/
│   ├── epsilon-architect.md      # entrevista + compilación de spec
│   ├── epsilon-planner.md        # plan read-only con contrato de salida JSON
│   ├── epsilon-builder.md        # build acotado + reglas de aislamiento
│   └── epsilon-integrator.md     # merge de worktrees (Nivel 1)
└── skills/
    ├── interview-spec/SKILL.md
    ├── plan-decomposition/SKILL.md
    ├── build-isolation/SKILL.md
    ├── diff-review/SKILL.md
    └── gate-triage/SKILL.md
```

### Catálogo de skills

| Skill | Para quién | Qué hace |
|---|---|---|
| `interview-spec` | Architect | Hace 2–3 preguntas incisivas, detecta ambigüedad, emite ` ```spec ` |
| `plan-decomposition` | Planner | Genera plan por fases con contrato `{summary,risks,steps[]}` y `filesToTouch` |
| `build-isolation` | Builder | Reglas: trabajar solo en worktree, no salir del root, no tocar `.git` |
| `diff-review` | Verifier/Documenter | Revisa el diff y produce observaciones estructuradas |
| `gate-triage` | Orquestador | Interpreta `QualityGateResult` y decide reintentar/entregar |

### Plantilla de skill (convención)

```markdown
---
name: interview-spec
description: Convierte un requerimiento ambiguo en una spec técnica formal
---

# Objetivo
...

# Procedimiento
1. ...
2. ...

# Contrato de salida
```spec
...
```
```

> Las skills son **datos versionados**, no código: se pueden editar sin recompilar y se auditan en git.

## 2. Definición de agentes

Cada agente de Epsilon se declara en `.opencode/agent/*.md` con frontmatter (modelo, permisos, tools) o vía config. Ejemplo conceptual:

```markdown
---
description: Planner read-only de SystemEpsilon
model: opencode/CHANGEME
tools:
  write: false
  edit: false
---
Eres el Planner de SystemEpsilon. Lees el repositorio y produces un plan...
```

El nombre del agente es **configurable** en `config/providers.json` (`RoleBinding.agent`), de modo que el usuario puede usar los agentes nativos (`plan`/`build`) o los especializados.

## 3. Puertos de extensión (código)

| Quiero añadir… | Implemento… | No toco… |
|---|---|---|
| Un proveedor de modelo | `ProviderConfig` en config + adaptador si no es OpenCode | Dominio ni UI |
| Un agente/rol | `RoleBinding` + archivo de agente/skill | Casos de uso |
| Una compuerta de calidad | nuevo adaptador de `QualityGatePort` (p. ej. QA-solver) | Hades ni driver |
| Un modo de aislamiento | adaptador de `IsolationPort` (p. ej. contenedor Docker) | Build |
| Un canal de notificación | adaptador de `EventLogPort` | Stream SSE |
| Un formato de export | renderer de reportes | Contratos |

## 4. Pipeline de compuertas (extensible)

```
build ─[Gate 1: Build OK (compila/testea)]─►
        [Gate 2: Hades runtime/UX]─►
        [Gate 3 (futuro): QA-solver código]─►
        [Gate 4 (futuro): cobertura/tests]─► Aprobado
```

Cada compuerta implementa el mismo puerto y devuelve un `QualityGateResult` normalizado. El orquestador no sabe *cuál* compuerta corre: solo agrega resultados y aplica política.

## 5. Sistema de plugins (futuro)

- Un plugin = paquete que registra: proveedores, skills, compuertas o renderers.
- Descubrimiento por `config/plugins.json` (allowlist explícita, sin auto-load por seguridad).
- Manifest con `name`, `version`, `capabilities`, `entry`.
- Sandbox: sin acceso a red ni FS fuera del contrato salvo permiso explícito.

## 6. Convenciones para contribuir

| Regla | Motivo |
|---|---|
| Un cambio de contrato = un ADR | Trazabilidad de decisiones |
| Zod primero; nunca tipos duplicados | Una sola verdad |
| Dominio puro: sin I/O | Testeable |
| Toda mutación vía `IsolationPort` | Reversible |
| Toda skill con contrato de salida | Parseable |
| Nombres `Mayusculas-Hipen` en carpetas de proyecto | Convención del ecosistema |

---
[← Seguridad](08-SEGURIDAD-Y-AISLAMIENTO.md) · [Índice](../README.md) · [Siguiente: Roadmap →](10-ROADMAP-Y-FASES.md)
