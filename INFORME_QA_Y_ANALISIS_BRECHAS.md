# INFORME DE AUDITORÍA QA Y ANÁLISIS DE BRECHAS
## SystemEpsilon — Sistema de Dirección y Conducción de Software Autónomo
**Fecha:** Septiembre 2026  
**Entorno:** Windows 11 / Node.js >=20 / pnpm Monorepo  
**Alcance:** Cobertura integral de Documentación (`docs/00` a `docs/24`, `ADR-0001` a `ADR-0018`), Código Fuente (`apps/*`, `packages/*`), Arquitectura y Robustez Operativa.

---

## 1. Resumen Ejecutivo y Diagnóstico Global

SystemEpsilon presenta una arquitectura conceptual de vanguardia: separación limpia de capas (Arquitecto, Conductor, Enjambre, Aislamiento y Puertas de Calidad), principios constitucionales estrictos (Keyless, Soberanía Local, No-Regresión) y un diseño de dominio desacoplado.

Sin embargo, tras una inspección forense del código fuente frente a los 25 documentos de especificación y los 18 ADRs, se identifica una **brecha sustancial entre el diseño teórico y la madurez de la implementación real**. Aunque el núcleo de dominio y la API en Hono compilan sin errores de tipado (`npm run typecheck` y `lint:boundaries` exitosos), el sistema presenta vulnerabilidades operativas en Windows, ausencia casi total de pruebas fuera del dominio, bloqueos sincrónicos en el Event Loop de Node.js, y desincronizaciones documentales críticas.

### Matriz de Madurez del Sistema

| Dimensión | Puntuación (1-10) | Estado | Hallazgo Principal |
| :--- | :---: | :---: | :--- |
| **Arquitectura Limpia y Fronteras** | **9.0 / 10** | Excelente | Dominio 100% puro sin imports de infra; contratos Zod estrictos. |
| **Coherencia Documentación vs Código** | **5.5 / 10** | Regular | Documentos `docs/01` y `docs/06` aún indican Express 5; `docs/05` no refleja la inversión de Hades (ADR-0018). |
| **Cobertura de Pruebas (Testability)** | **3.0 / 10** | Crítico | Solo 4 archivos de test en todo el monorepo (solo `packages/domain`). Cero tests en API, aislamiento, persistencia ni adaptadores. |
| **Resiliencia Operativa en Windows** | **4.0 / 10** | Crítico | Bloqueos de archivos (`EBUSY`/`EPERM`) en `rmSync` de worktrees; ausencia de árbol de procesos (`tree-kill`) para procesos huérfanos de OpenCode. |
| **Rendimiento del Servidor HTTP** | **5.0 / 10** | Riesgo | Operaciones I/O masivas sincrónicas (`readdirSync`, `copyFileSync`, `code-indexer`) ejecutadas directamente en el Event Loop de Hono. |
| **Completitud Funcional (Roadmap)** | **6.5 / 10** | En Progreso | Grafo DAG implementado con detección de ciclos (Kahn), pero ejecución en `runAgentBuild` sigue siendo secuencial (falta Wavefront concurrente). |

---

## 2. Auditoría Cruzada: Documentación vs. Implementación Real

A continuación se detalla el contraste punto por punto entre lo especificado en la documentación y lo que realmente ejecuta el código fuente.

### 2.1 Desalineaciones Críticas Detectadas

#### A. Servidor HTTP: Express 5 vs. Hono
* **Documentación (`docs/01`, `docs/06`):** Declara taxativamente que la API REST está montada sobre `Express 5`, utilizando middlewares estándar de Express y `@types/express`.
* **Implementación Real (`apps/api-server`, `ADR-0012`):** El servidor fue migrado íntegramente a `Hono` con `@hono/node-server`, `@hono/zod-validator` y `hono/streaming`.
* **Impacto:** Cualquier desarrollador o agente que consulte `docs/06-ARQUITECTURA-API-REST.md` intentará implementar middlewares o handlers incompatibles con Hono.

#### B. Integración con Hades: Orquestación Externa vs. Inversión Autónoma
* **Documentación (`docs/05-HADES-INTEGRACION.md`, `ADR-0002`):** Establece que Epsilon depende de Hades como certificador externo que valida cada paso antes de continuar la ejecución (Epsilon llamaba a Hades como un paso bloqueante).
* **Implementación Real (`ADR-0018`, `packages/verification`, `routes/qa.ts`):** ADR-0018 desacopló totalmente a Hades. Epsilon implementó `InternalVerificationGate` (ejecución autónoma de `typecheck`, `test` y `build` locales). Hades quedó relegado a un receptor pasivo opcional vía `/api/qa/intake`. `docs/05` no fue actualizado y sigue describiendo el modelo acoplado obsoleto.

#### C. Comunicación en Tiempo Real: WebSockets vs. Server-Sent Events (SSE)
* **Documentación (`docs/00`, `docs/01`):** Menciona streams bidireccionales por WebSockets para el feedback de agentes.
* **Implementación Real (`ADR-0015`, `packages/contracts`, `apps/api-server`):** Toda la comunicación en tiempo real se implementó unidireccionalmente mediante **Server-Sent Events (SSE)** con cabeceras `Last-Event-ID` y números de secuencia monótonos `seq`.

#### D. Base de Datos y Persistencia: Postgres Estricto vs. Fallback Silencioso en Memoria
* **Documentación (`docs/07-SISTEMA-DE-PERSISTENCIA.md`, `ADR-0014`):** Define a PostgreSQL con Drizzle ORM como la fuente de verdad persistente para proyectos, sesiones, specs y eventos.
* **Implementación Real (`apps/api-server/src/context.ts`, `packages/persistence/src/index.ts`):** Si `DATABASE_URL` no está definida o Postgres no responde en 2500ms, el sistema cae silenciosamente a `MemoryRepository` y `MemoryEventLog`. En el dashboard no se advierte que los datos son volátiles, por lo que un reinicio del servidor borra proyectos y streams en progreso sin previo aviso.

---

## 3. Lo que está Faltando (Gaps de Implementación)

### 3.1 Cobertura de Pruebas Automatizadas
Actualmente existen únicamente **4 suites de pruebas** (`packages/domain/src/*.test.ts`) con 21 tests que validan la máquina de estados, el DAG de planes y la política de gates. Falta por completo:
1. **Tests de Integración de API (`apps/api-server`):** No existe ninguna prueba unitaria ni de integración con `@hono/testing` o `supertest` para validar los endpoints (`/api/projects`, `/api/sessions/:id/chat`, `/api/builds`, `/api/vault`).
2. **Tests de Adaptadores de OpenCode (`packages/opencode`):** No hay pruebas que simulen la salida de OpenCode CLI ni la respuesta JSON del servidor OpenCode para validar el parsing de planes o la normalización de eventos ante errores inesperados de sintaxis.
3. **Tests de Aislamiento (`packages/isolation`):** No existen tests automatizados que creen y limpien worktrees reales de git ni snapshots para verificar el comportamiento ante rutas con espacios o caracteres especiales en Windows.
4. **Tests de Repositorio (`packages/persistence`):** No se verifica el comportamiento concurrente de `MemoryEventLog` ni las consultas SQL generadas por `PostgresRepository`.

### 3.2 Endpoint de Cancelación y AbortController en Builds
* En `apps/api-server/src/routes/builds.ts`, un build se inicia con `void startBuild(ctx, run, model);`.
* **Falta:** No existe un endpoint `POST /api/builds/:runId/cancel`. Si un agente entra en bucle infinito o ejecuta un comando bloqueante, el usuario no tiene mecanismo desde la API ni desde el Dashboard para cancelar el proceso.

### 3.3 Ejecución Concurrente en Wavefront (Paralelismo de Subagentes)
* En `packages/domain/src/plan-graph.ts` se implementó el algoritmo de Kahn para calcular el orden topológico de tareas (`topologicalSort`) y detectar dependencias.
* **Falta:** En `apps/api-server/src/usecases/build-exec.ts`, la ejecución ignora los niveles de paralelismo y ejecuta todo secuencialmente dentro de un único worktree. No se implementó el enjambre de múltiples worktrees concurrentes prometido en `docs/04-ENJAMBRE-DE-SUBAGENTES.md` y `ADR-0006`.

### 3.4 Sincronización Distribuida de Eventos en Postgres
* En `packages/persistence/src/postgres-event-log.ts`, los eventos se guardan en la tabla `stream_events`, pero los suscriptores activos se gestionan en una variable en memoria local:
  ```ts
  private readonly listeners = new Map<string, Set<(event: StreamEvent) => void>>();
  ```
* **Falta:** Si se despliega más de una instancia del servidor o un worker en segundo plano, los eventos no llegan a los clientes conectados a otra instancia porque no se implementó PostgreSQL `LISTEN / NOTIFY`.

---

## 4. Lo que No se Implementó Bien (Riesgos Técnicos y Antipatrones)

### 4.1 Aislamiento en Windows: Bloqueo de Archivos (`EBUSY`) y Ramas Huérfanas
* **Ubicación:** `packages/isolation/src/isolation.ts`
* **Deficiencia:** 
  1. En el método `finish(workdir, keep)`:
     ```ts
     async finish(workdir: string, keep: boolean): Promise<void> {
       if (keep) return;
       if (workdir.includes(`${path.sep}.epsilon${path.sep}`)) {
         rmSync(workdir, { recursive: true, force: true });
       }
     }
     ```
     No se ejecuta `git worktree remove --force <worktreePath>`. Al usar solo `rmSync`, Git deja metadatos corruptos en `.git/worktrees/<runId>` y la rama `epsilon/<runId>` jamás se elimina.
  2. En Windows, si herramientas de indexación (TypeScript Server, antivirus, Vite) mantienen handles abiertos sobre archivos del worktree, `rmSync` arroja una excepción no controlada `EBUSY: resource busy or locked`. No existe mecanismo de reintentos con backoff exponencial.

### 4.2 Bloqueo del Event Loop por Operaciones Sincrónicas en Node.js
* **Ubicación:** `apps/api-server/src/usecases/code-indexer.ts` y `packages/isolation/src/isolation.ts`
* **Deficiencia:**
  - `code-indexer.ts` indexa hasta 300 archivos usando `readdirSync` y `readFileSync` iterativos sobre el hilo principal de Node.js.
  - `copyTree` en `isolation.ts` copia árboles completos de archivos recursivamente usando `readdirSync`, `mkdirSync` y `copyFileSync` síncronos.
  - **Consecuencia:** Durante la preparación de un snapshot o la indexación de código en proyectos grandes, el servidor Hono se congela, bloqueando todas las conexiones SSE activas y demorando respuestas HTTP del resto de usuarios.

### 4.3 Indexador de Código Basado en Regex Frágiles
* **Ubicación:** `apps/api-server/src/usecases/code-indexer.ts` (Líneas 100-145)
* **Deficiencia:**
  - La extracción de símbolos y dependencias se realiza mediante expresiones regulares (`/^export\s+(?:default\s+)?(?:async\s+)?function\s+([A-Za-z0-9_$]+)/`, etc.).
  - Las regex no identifican funciones anónimas asignadas a constantes (`const miFn = () => {}`), métodos de clases, types anidados ni sintaxis compleja de TypeScript. Además, pueden producir falsos positivos masivos con comentarios o strings multilínea.

### 4.4 Gestión de Procesos Hijos en OpenCode CLI
* **Ubicación:** `packages/opencode/src/cli-adapter.ts` (Método `run`)
* **Deficiencia:**
  - Se ejecuta `spawn(this.bin, args, { cwd, shell: this.exe.shell, ... })` dentro de una `Promise` sin `timeout`.
  - Si el binario de OpenCode se bloquea esperando interacción en stdin o por un deadlock de red, la promesa queda colgada indefinidamente.
  - En Windows, al matar un proceso iniciado con `shell: true`, el shell `cmd.exe` o `powershell.exe` se cierra pero el proceso hijo de Node/OpenCode queda como un proceso zombie consumiendo CPU/RAM.

---

## 5. Lo que se Puede Mejorar (Recomendaciones de Vanguardia)

### 5.1 Adopción de AST Real para el Vault (Tree-sitter WASM)
* **Propuesta:** Reemplazar las expresiones regulares de `code-indexer.ts` por `web-tree-sitter` o la TypeScript Compiler API en un Worker Thread (`node:worker_threads`).
* **Beneficio:** Extracción precisa y semántica del grafo de dependencias, detección de llamadas reales a funciones y tipos heredados, sin congelar el Event Loop del servidor.

### 5.2 Implementación de AbortController y Timeouts en OpenCode
* **Propuesta:** Incorporar `AbortSignal` en `ExecutionAgentPort` y `OpencodeCliAdapter`. Integrar la librería `tree-kill` para garantizar la terminación limpia de árboles de procesos en Windows ante cancelaciones o timeouts configurables.

### 5.3 Resiliencia en el Manejo de Worktrees de Git
* **Propuesta:** Modificar `GitWorktreeSnapshotIsolator`:
  1. Ejecutar formalmente `git worktree remove --force <path>` antes de eliminar cualquier archivo.
  2. Ejecutar `git branch -D epsilon/<runId>` al finalizar la tarea si no se desea conservar la rama.
  3. Envolver las operaciones de borrado en una función de reintentos (`retryWithBackoff`) para tolerar los bloqueos temporales `EBUSY` típicos del sistema de archivos NTFS en Windows.

### 5.4 Arquitectura de Almacenamiento Dual y Visibilidad de Estado
* **Propuesta:** 
  - Si el sistema cae al modo `memory`, exponer una cabecera HTTP `X-Epsilon-Storage: memory` y un indicador visual claro en el Dashboard ("Modo Volátil: Postgres no conectado").
  - Ofrecer soporte nativo para **SQLite / Turso / LibSQL** como base de datos local embebida sin requerir un servidor Postgres externo, manteniendo la persistencia real aún en modo 100% offline y keyless.

### 5.5 Automatización de Tests de Integración en el Pipeline
* **Propuesta:** Crear una suite `test:integration` con Vitest que levante la aplicación Hono con un repositorio en memoria y valide:
  - Ciclo completo de vida de un proyecto y creación de sesión.
  - Normalización y parsing de planes con casos extremos (malformados, ciclos cíclicos intencionales).
  - Flujo completo de SSE recibiendo eventos de fase, salida de consola y término de ejecución.

---

## 6. Plan de Acción Priorizado (Roadmap de Remediación)

| Prioridad | Tarea | Componente Afectado | Impacto |
| :---: | :--- | :--- | :--- |
| **P0** | **Limpieza de Worktrees y Manejo de `EBUSY` en Windows** | `packages/isolation` | Evita ramas huérfanas y errores fatales al limpiar archivos. |
| **P0** | **Agregar Timeouts y AbortController a CLI de OpenCode** | `packages/opencode`, `apps/api-server` | Previene procesos colgados y habilita cancelación de tareas. |
| **P1** | **Suite de Tests de Integración (API y Contratos)** | `apps/api-server`, `packages/contracts` | Garantiza confiabilidad y previene regresiones en endpoints. |
| **P1** | **I/O Asincrónico y Worker Threads en Code Indexer** | `apps/api-server` | Elimina la degradación de latencia del servidor en proyectos grandes. |
| **P2** | **Actualización y Alineación Documental** | `docs/01`, `docs/05`, `docs/06` | Sincroniza la arquitectura documentada con Hono y ADR-0018. |
| **P2** | **Persistencia Embebida Alternativa (SQLite/Turso)** | `packages/persistence` | Provee persistencia local real sin depender de un servidor Postgres externo. |
