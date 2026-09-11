# 23 — Herramientas, MCP y conocimiento externo

> Cómo darle a Epsilon **más capacidad** sin romper la **Ley 1 (keyless)**: los agentes pueden usar MCP servers, plugins y custom tools de OpenCode. Este doc cataloga los mejores y cómo activarlos.

## 1. Cómo se inyectan

- OpenCode soporta tres extensiones: **MCP servers** (`mcp` en la config), **plugins** (`plugin`) y **custom tools** (`.opencode/tools/*.ts`).
- Epsilon pasa a los agentes su config adicional vía `OPENCODE_CONFIG`:
  - Archivo: `config/opencode-runtime.json` (por defecto, con MCP **deshabilitados**).
  - Activación: `OPENCODE_ENABLE_MCP=true` en `.env`.
  - Ruta configurable: `OPENCODE_RUNTIME_CONFIG=`.
- Los agentes `epsilon-*` se exponen con `OPENCODE_CONFIG_DIR` (ver `docs/16`).

> **Opt-in por diseño:** MCP añade contexto y puede requerir red; por eso viene **deshabilitado**. Se activa solo cuando el usuario lo decide.

## 2. Catálogo de herramientas recomendadas (2026)

| Herramienta | Tipo | Keyless | Para qué | Notas |
|---|---|---|---|---|
| **Context7** (`@upstash/context7-mcp`) | MCP local | ✅ sin API key | Docs actualizadas de librerías → menos alucinación en el builder | Muy alto valor para plan/build |
| **Filesystem** (`@modelcontextprotocol/server-filesystem`) | MCP local | ✅ | Lectura/escritura **scoped** a directorios permitidos | Pasar solo rutas necesarias |
| **Memory** (`@modelcontextprotocol/server-memory`) | MCP local | ✅ | Grafo de conocimiento local (entidades/relaciones) entre sesiones | Complementa el Vault |
| **Playwright MCP** (Microsoft) | MCP local | ✅ | QA de navegador, formularios, a11y | Alternativa propia de la futura conexión con Hades |
| **GitHub MCP** (oficial) | MCP | ⚠️ token | Repos, PRs, issues, búsqueda de código | Útil para revisar cambios |
| **Postgres MCP** (oficial) | MCP local | ✅ | Introspección de esquema (read-only) | Para el propio Postgres de Epsilon |
| **Brave Search** (oficial) | MCP | ⚠️ key (free tier) | Búsqueda web determinista | El usuario ya tiene webfetch/websearch |
| **codebase-memory-mcp** | MCP local | ✅ | Grafo de código (funciones/clases/llamadas) vía Tree-sitter, 158 lenguajes | Alimenta el Vault con estructura de código |
| **Memory Vault** | Servicio | ✅ self-host | Postgres+pgvector, búsqueda híbrida, MCP | Opción si se quiere RAG persistente |

## 3. Plugin de OpenCode (custom tools)

Se pueden añadir herramientas propias en `.opencode/tools/*.ts` (p. ej. consultar el Vault o el grafo de Epsilon durante un build). Ejemplo de alto valor: una tool `epsilon_vault_search` para que el planner consulte decisiones previas.

## 4. Estado en Epsilon

| Capacidad | Estado |
|---|---|
| Inyección de `OPENCODE_CONFIG` (MCP/plugins) | ✅ implementada (opt-in) |
| `config/opencode-runtime.json` (Context7 + Playwright **habilitados**, Memory off) | ✅ |
| **Context7 para `epsilon-planner`/`epsilon-builder`** | ✅ (se inyecta solo en runs de plan/build) |
| **Playwright MCP** | ✅ habilitado en el runtime config |
| **Self-QA de navegador** (`POST /api/builds/:runId/browser-qa`) | ✅ (Playwright real; Chromium instalado; fallback HTTP) |
| **Indexador de código interno** (símbolos + **llamadas/imports/herencia**) | ✅ símbolos del proyecto en el Vault |
| `GET /api/tools` (catálogo + conectividad) + **modal de herramientas** en la UI | ✅ |
| UI para activar/desactivar MCP | ⏳ futuro |
| `codebase-memory-mcp` (grafo de código externo) | ⏳ alternativa al indexador interno |

## 5. Recomendaciones (implementadas)

1. **Context7** activado para `epsilon-planner`/`epsilon-builder` cuando `OPENCODE_ENABLE_MCP=true` (docs vivas, keyless).
2. **Playwright MCP** habilitado + endpoint de **self-QA de navegador** con fallback HTTP (no rompe si no hay navegador).
3. **Indexador de código interno** que puebla el **Vault** con funciones/clases/interfaces reales del proyecto (alternativa keyless y offline a `codebase-memory-mcp`).

> Todo lo anterior respeta la **Ley 1**: por defecto keyless; si una herramienta requiere clave (GitHub/Brave), se configura **dentro de OpenCode**, no en Epsilon.

---
[← Vault & Graphiti](22-VAULT-Y-GRAPHITI.md) · [Índice](../README.md)
