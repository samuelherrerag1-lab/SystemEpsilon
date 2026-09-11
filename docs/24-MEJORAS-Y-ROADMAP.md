# 24 — Auditoría, mejoras y roadmap

> Consolidación de: bugs visuales/UX encontrados (incl. por el **self-QA de navegador**), mejoras arquitectónicas y backlog priorizado.

## 1. Auditoría visual / UX

### Encontrado y corregido
| Área | Problema | Fix |
|---|---|---|
| Chat | El mensaje del usuario **no aparecía** al enviar | Envío **optimista** (aparece al instante) |
| Chat | No se veía el trabajo del Arquitecto (tools/razonamiento) | **Trace en vivo** (reasoning/tool/step/error) + texto typed |
| Chat | Poco fluido | Auto-scroll, animación `msg-enter`, indicador "Pensando…" |
| Accesibilidad | Faltaba landmark `<main>` y `<h1>` (lo detectó el self-QA) | Añadidos (`<main aria-label>` + `<h1 class="sr-only">`) |
| Hades Lab | Botón "Browser QA" deshabilitado salvo build completado | Habilitado si existe un run |
| Vue/Vault | Grid/overlays podían solaparse en pantallas pequeñas | Layout con `min-w`/`overflow` y overlays acotados |

### Pendientes (menores)
- `aria-label` en todos los botones solo-icono (hoy tienen `title`).
- Foco visible uniforme en controles del Vault.
- Skeletons de carga en Vault/Swarm/Diff (hoy texto plano).

## 2. Mejoras arquitectónicas

### Corto plazo (bajo esfuerzo, alto valor)
1. **Extraer `useConductor`**: `App.tsx` es el archivo más grande; separar el estado/handlers del chat en un hook.
2. **Extraer `@epsilon/knowledge`**: mover `code-indexer`, `embedding` y `browser-qa` a un paquete (hexagonal; hoy viven en `apps/api-server/src/usecases`).
3. **Tests de contrato** de los endpoints nuevos (vault/search/semantic/code/tools/browser-qa).
4. **Retención de `stream_events`**: job que purga por `EVENTS_RETENTION_DAYS`.

### Medio plazo
5. **Persistir el grafo de código** (`code_symbols`, `code_edges`) con **re-indexado incremental** por hash de archivo (hoy se recomputa on-demand).
6. **Cache de embeddings en Postgres/pgvector** en lugar de recomputar por consulta.
7. **Auth local opcional** (token) + validación de `Origin`/CSRF en mutaciones; HMAC si Epsilon y Hades cruzan máquina.
8. **Sidecar de OpenCode gestionado** con apagado ordenado (hoy el transporte servidor se asume externo).

### Largo plazo
9. **Enjambre (F8)**: workers paralelos en worktrees + integrador, ya preparado por `WorkPacket`/`SwarmPlan`.
10. **Hades entrante real (F9)**: intake ya implementado; falta el productor.
11. **Memoria de decisiones**: persistir `decisions` y reflejarlas como nodos `decision` del Vault.

## 3. Backlog de funciones

| Función | Descripción | Impacto |
|---|---|---|
| **⌘K global** | Buscar en todo el Vault (fuzzy) desde la paleta | Alto |
| **Timeline interactivo** | Filtrar por tipo/tiempo en el Vault | Medio |
| **Comunidades con color** | Colorear el grafo por comunidad (label propagation) | Medio |
| **Export a Obsidian real** | Escribir notas en un vault configurado (bidireccional) | Medio |
| **Ingesta de `docs/`/ADRs** | Indexar markdown del proyecto objetivo como nodos | Alto |
| **Panel de tokens/coste** | Parsear `step_finish` (tokens, cost) y graficar | Medio |
| **CI** | Workflow `typecheck` + `test` + `build` (+ e2e) | Alto |
| **Plantillas** | Specs/planes reutilizables por tipo de proyecto | Medio |
| **Multi-proyecto** | Vault global entre proyectos | Medio |
| **Voz (Whisper local)** | Instruir al Conductor por voz, keyless | Bajo |

## 4. Priorización (impacto × esfuerzo)

| Prioridad | Item | Esfuerzo |
|---|---|---|
| P1 | `useConductor` (App más mantenible) | Bajo |
| P1 | Tests de contrato de endpoints | Bajo |
| P1 | `aria-label`/foco (a11y) | Bajo |
| P2 | `@epsilon/knowledge` (paquete) | Medio |
| P2 | Persistir grafo de código + re-index incremental | Medio |
| P2 | ⌘K global + ingesta de `docs/` | Medio |
| P3 | Enjambre (F8) / Hades entrante (F9) | Alto |
| P3 | Auth local + sidecar | Medio |

## 5. Estado actual (resumen)

- **F1–F6** implementados (driver, arquitecto SSE, plan+DAG, build aislado, compuerta interna, auto-corrección).
- **Vault/Graphiti**: grafo + episodios + temporal + búsqueda (texto y **semántica local** con fallback hash) + timeline + comunidades + **export Obsidian** + **grafo de código** (símbolos, llamadas, imports).
- **Herramientas**: inyección MCP opt-in (Context7/Playwright), catálogo en `GET /api/tools` y **modal de herramientas** en la UI.
- **Self-QA de navegador** con **Playwright real** (Chromium instalado) y fallback HTTP.
- **UI Mockup-2**: sidebar + 5 vistas, chat optimista/fluido con trace.

---
[← Herramientas MCP](23-HERRAMIENTAS-MCP-Y-CONOCIMIENTO.md) · [Índice](../README.md)
