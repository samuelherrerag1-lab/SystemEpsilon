# 22 — Vault de Obsidian & Graphiti

> Vista de grafo de conocimiento sobre los datos de Epsilon: proyectos, sesiones, specs, planes, pasos, archivos, runs y compuertas de QA. Inspirada en el grafo de Obsidian y en Graphiti (grafo de conocimiento temporal). Ver `Mockup-2.html`.

## 1. Objetivo

Dar una lectura **relacional** del trabajo de Epsilon: cómo se conectan una idea (spec) → su plan → sus pasos → los archivos que toca → los runs que lo ejecutan → su verificación. Permite navegar el conocimiento acumulado y detectar dependencias.

## 2. Modelo

```ts
type VaultNodeType = 'project'|'session'|'spec'|'plan'|'step'|'run'|'gate'|'qa'|'file'|'decision';
interface VaultNode { id; type; label; subtitle; tags[]; meta }
interface VaultEdge { id; from; to; label }
interface VaultGraph { nodes; edges; generatedAt }
```

Relaciones principales:

```
project ─tiene→ session ─produce→ spec ─planifica→ plan ─paso→ step ─toca→ file
project ─ejecuta→ run ─verifica→ gate
project ─recibe QA→ qa
plan ─ejecuta→ run
```

## 3. Backend

- Endpoint: `GET /api/vault/graph?projectId=<id>` (opcional).
- Construye el grafo **on-demand** desde el repositorio (`listProjects`, `listSpecs`, `listPlans`, `listRuns`, `getGate`, `listQaReports`). No requiere tablas nuevas.
- Tags derivados: tipo, estado (aprobado/pendiente, passed/failed), stack, fuente de QA.
- `meta` incluye problem/criterios, resumen/riesgos, dimensiones/hallazgos, etc., para el inspector.

## 4. Frontend — `VaultView`

- **Canvas 2D con simulación de fuerzas** (repulsión + resortes + centrado) estilo Obsidian.
- **Colores por tipo**; radio por grado (número de enlaces); etiquetas para nodos relevantes.
- **Interacción:** clic para seleccionar, arrastrar para reposicionar.
- **Filtros por tipo** (project/spec/plan/step/run/gate/qa/file).
- **Drawer de inspección (Graphiti style):** tipo, título, subtítulo, tags y nº de enlaces.
- Se activa desde el **conmutador de vista** de la topbar (Conductor ⇄ Vault).

## 5. Roadmap (Graphiti completo)

| Nivel | Estado |
|---|---|
| Grafo de entidades + relaciones (este doc) | ✅ implementado |
| Temporalidad (timestamps por nodo/edge, línea de tiempo) | ⏳ siguiente |
| Ingesta de "episodios" (mensajes de chat, eventos) como nodos | ⏳ |
| Búsqueda semántica sobre el grafo (embeddings) | ⏳ |
| Búsqueda/consulta y comunidades (clustering) | ⏳ |
| Edición de notas markdown del vault (Obsidian real) | ⏳ |

> Alineado con la **Ley 1 (keyless)**: el grafo se deriva de la base local; no requiere servicios externos.

## 6. QA del Vault

- Verificado con datos reales del dogfooding: 93 nodos / 122 enlaces en el proyecto demo.
- `vite build` ✅ · `tsc` ✅.

---
[← Análisis de robustez](21-ANALISIS-DE-ROBUSTEZ-Y-PROPUESTAS-TECNOLOGICAS.md) · [Índice](../README.md)
