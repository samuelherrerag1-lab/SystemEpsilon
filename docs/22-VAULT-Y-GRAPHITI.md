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

## 5. Graphiti completo (temporal + episodios + búsqueda + comunidades)

| Capacidad | Endpoint | Estado |
|---|---|---|
| Grafo de entidades + relaciones | `GET /api/vault/graph` | ✅ |
| **Episodios** (mensajes de chat como nodos temporales) | incluidos en el grafo (`type: episode`) | ✅ |
| **Temporalidad** (`at` en nodos/aristas) | incluida en el grafo | ✅ |
| **Búsqueda** rankeada (label/subtitle/tags/meta) | `GET /api/vault/search?q=&projectId=` | ✅ |
| **Timeline** (eventos ordenados por tiempo) | `GET /api/vault/timeline?projectId=` | ✅ |
| **Comunidades** (componentes conexas) | `GET /api/vault/communities?projectId=` | ✅ |
| **Búsqueda semántica** (embeddings locales) | `GET /api/vault/semantic?q=&projectId=` | ✅ (Ollama `nomic-embed-text` con fallback hash determinista keyless) |
| **Export Obsidian** (notas markdown) | `GET /api/vault/export?projectId=` | ✅ |
| **Nodos de código** (funciones/clases/interfaces) | `GET /api/vault/graph?includeCode=true` | ✅ (indexador interno keyless) |
| **Relaciones de código** (define / **calls** / **imports** / extends) | `GET /api/vault/code?projectId=` | ✅ (77 archivos · 275 símbolos · 100 llamadas · 95 imports en el repo propio) |
| Edición de notas markdown del vault | — | ⏳ futuro |

> **Keyless:** todo el grafo se deriva de Postgres local; sin servicios externos.

Verificado con datos reales del dogfooding: **120 nodos / 149 enlaces** (24 episodios), búsqueda funcional, 96 entradas de timeline y comunidades calculadas.

---
[← Análisis de robustez](21-ANALISIS-DE-ROBUSTEZ-Y-PROPUESTAS-TECNOLOGICAS.md) · [Índice](../README.md)
