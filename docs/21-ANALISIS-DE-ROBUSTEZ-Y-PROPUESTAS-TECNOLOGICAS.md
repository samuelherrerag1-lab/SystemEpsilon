# 21 — Análisis de Arquitectura Limpia, Nuevas Tecnologías y Robustez

> **Propósito:** Documento de investigación y análisis arquitectónico complementario para **SystemEpsilon**.  
> **Estado:** Propuestas y recomendaciones de diseño técnico de alto impacto sin alterar la base documental existente ni contravenir la [CONSTITUCIÓN](CONSTITUCION.md).

---

## 1. Diagnóstico Integral del Estado Actual

La documentación de **SystemEpsilon** (documentos `00` al `20`, Constitución y ADRs `0001` al `0011`) presenta un nivel de madurez, disciplina y rigor conceptual sobresaliente:
- **Separación de planos cognitivo y ejecutor:** La distinción estricta entre especificación/planificación (no-mutación con `edit: deny` y hash verification) y ejecución (aislamiento vía `git worktree` + snapshot de sistema de archivos) erradica el fallo más común de los asistentes de código.
- **Ley 1 Inviolable (Keyless y 100% gratuito):** El desacoplamiento radical de credenciales mediante el servidor/CLI local de OpenCode convierte a Epsilon en un orquestador agnóstico, seguro y sin costos marginales.
- **Arquitectura Hexagonal:** La regla de dependencias `infraestructura → aplicación → dominio` preserva la pureza del núcleo, permitiendo reemplazar transportes y compuertas sin contaminar la lógica de negocio.
- **Contratos únicos:** Validación de fronteras de proceso gobernada exclusivamente por esquemas Zod (`packages/contracts`).

A pesar de esta sólida base, al analizar la transición de la documentación a la implementación de grado de producción en sistemas complejos multi-agente, emergen **vectores de fragilidad latentes**, **cuellos de botella operativos** y **oportunidades de modernización tecnológica**.

---

## 2. Refinamiento de Arquitectura Limpia & DDD

### 2.1 Segregación de Interfaces en el Plano de Agentes (ISP)
En `docs/17-MODULARIDAD-Y-FRONTERAS.md`, la interfaz `CodeAgentPort` agrupa responsabilidades heterogéneas:
```ts
// Estado actual:
export interface CodeAgentPort {
  listModels(): Promise<ProviderCatalog>;
  listAgents(): Promise<AgentInfo[]>;
  generatePlan(input: PlanInput): Promise<ExecutionPlan>;
  executeBuild(input: BuildInput, sink: (e: StreamEvent) => void): Promise<BuildResult>;
  abort(sessionId: string): Promise<void>;
}
```
**Problema:** La fase de Entrevista/Arquitecto o la UI de configuración no deberían depender de un puerto que expone `executeBuild` o `abort`.  
**Recomendación Clean Architecture:** Aplicar el *Interface Segregation Principle* (ISP) en el dominio, manteniendo una clase adaptadora unificada en infraestructura si se desea:
```ts
// Dominio: interfaces segregadas
export interface ModelCatalogPort {
  listModels(): Promise<ProviderCatalog>;
  listAgents(): Promise<AgentInfo[]>;
}

export interface PlanningAgentPort {
  generatePlan(input: PlanInput): Promise<ExecutionPlan>;
}

export interface ExecutionAgentPort {
  executeBuild(input: BuildInput, sink: (e: StreamEvent) => void): Promise<BuildResult>;
  abort(sessionId: string): Promise<void>;
}

// Infraestructura: OpencodeServerAdapter implementa los 3 puertos
export class OpencodeServerAdapter implements ModelCatalogPort, PlanningAgentPort, ExecutionAgentPort { ... }
```

### 2.2 Entidades Ricas vs. Modelo Anémico de Dominio
En `docs/02-CONTRATOS-DE-DATOS.md`, los tipos inferidos de Zod son estructuras de datos puras (DTOs). Si los casos de uso manipulan directamente estas propiedades (`plan.approvedByUser = true`), el dominio cae en un **Anemic Domain Model**:
- **Solución DDD:** Crear clases de entidad ricas en `@epsilon/domain` que encapsulen sus invariantes y reglas de transición de estado:
  - `ExecutionPlan.approve(userId)`: Valida que contenga al menos 1 paso válido, que no tenga ciclos y sella la propiedad.
  - `TechnicalSpec.markReady()`: Verifica que no existan `openQuestions` pendientes y que todos los criterios de aceptación sean verificables.
  - Los esquemas Zod en `@epsilon/contracts` se reservan para DTOs, validación de fronteras (HTTP/SSE/DB) y serialización.

### 2.3 Patrón Transactional Outbox / Event Log para Eventos de Stream
En `docs/06-BACKEND.md` se propone un `EventEmitter` en memoria (`event-bus.ts`) con persistencia paralela o secundaria en `stream_events`.
- **Riesgo:** Si el servidor se reinicia inesperadamente en mitad de un build largo o la conexión SSE experimenta latencia, eventos emitidos en memoria pueden perderse antes de tocar la base de datos, corrompiendo la secuencia incremental `seq`.
- **Patrón Outbox / Append-Only Log:** Los eventos generados por OpenCode o el orquestador se escriben de forma atómica en `stream_events` (con `seq` auto-incremental garantizado por secuencia de Postgres) y los suscriptores activos de SSE consumen la cola mediante un canal de notificación local (`pg_notify` o polling reactivo con `EventEmitter` sincronizado a la escritura).

---

## 3. Tecnologías Modernas Recomendadas (Stack 2025/2026)

| Capa | Propuesta Actual en Docs | Alternativa de Alta Robustez | Justificación Técnica |
|---|---|---|---|
| **Servidor HTTP & SSE** | Express 5 | **Hono** (Node / `@hono/node-server`) | Express 5 arrastra arquitectura de callbacks de hace una década. Hono es 4-6x más rápido, nativo en TypeScript con tipos completos de extremo a extremo, manejo de SSE declarativo con `streamSSE()` y middlewares nativos con Zod (`@hono/zod-validator`). |
| **Capa de Persistencia** | `pg` directo (SQL plano) | **Drizzle ORM** o **Kysely** | `pg` puro carece de validación de tipos en tiempo de compilación. Drizzle ORM ofrece type-safety absoluto en SQL sin la sobrecarga pesada de Prisma, migraciones atómicas automáticas, y soporte nativo para `jsonb` tipado con Zod. |
| **Gestión de Monorepo** | npm workspaces | **pnpm workspaces + Turborepo** | `npm` permite "phantom dependencies" (importar módulos no declarados en el package.json del workspace). `pnpm` utiliza enlaces duros y aislamiento estricto. Turborepo añade caching determinista de pipelines (`typecheck`, `test`, `build`). |
| **Resiliencia de JSON** | Regex / `extractJson` | **`jsonrepair`** + Zod SafeParse | Los modelos a menudo omiten comillas finales o dejan comas trailing en JSON. `jsonrepair` soluciona automáticamente el 98% de fallos sintácticos antes de que lleguen a fallar en Zod. |
| **Gestor de Procesos en Windows** | `taskkill /pid <pid> /T /F` directo | **Windows Job Objects** / `tree-kill` | En Windows, si un proceso hijo crea subprocesos desconectados, `taskkill` puede no alcanzar procesos zombis. Un Windows Job Object garantiza que al terminar el proceso padre se destruyan indefectiblemente todos los subprocesos hijos. |

---

## 4. Estrategias de Robustez Operativa

### 4.1 Motor de Grafo Acíclico Dirigido (DAG Engine) para el Plan
El `ExecutionPlan` define `steps` con `dependsOn: string[]` y `filesToTouch: string[]`. Para evitar estancamientos y permitir el enjambre de la Fase F8:
1. **Detección de Ciclos en Tiempo de Planificación:** Aplicar el algoritmo de ordenamiento topológico de Kahn al validar el plan. Si hay dependencia circular, el plan es rechazado en el dominio antes de requerir aprobación humana.
2. **Matriz de Conflicto de Archivos:**
   $$\text{Conflicto}(A, B) = \text{filesToTouch}(A) \cap \text{filesToTouch}(B) \neq \emptyset$$
   Si dos pasos independientes no comparten archivos, pueden programarse en paralelo (*Wavefront Parallelism*). Si comparten archivos, el dominio fuerza una dependencia implícita para ejecutarlos en serie.

### 4.2 Candados Distribuidos / Bloqueo Concurrente en Git Worktrees
En Windows, operaciones simultáneas sobre el mismo repositorio Git pueden provocar corrupción del índice (`index.lock`) o fallos `EBUSY` al eliminar carpetas debido a antivirus, indexadores de Windows o file watchers (como Vite/TypeScript).
- **Mecanismo:** Implementar un candado transaccional a nivel de proyecto mediante **Postgres Advisory Locks**:
  ```sql
  SELECT pg_try_advisory_lock(hashtext(:projectId));
  ```
- **Limpieza Defensiva de Worktrees:**
  - Ejecutar `git worktree prune` previo a la creación.
  - Implementar reintentos con backoff exponencial y desconexión explícita de observadores de archivos antes de borrar snapshots o worktrees.

### 4.3 Cadena de Fallback Multicapa para el Plan de Ejecución
Para garantizar que nunca se rompa el paso de `Plan` a `Build`:
```
Nivel 1: OpenCode Server nativo con `format: json_schema` (Validación en el motor)
    ↓ (Falla StructuredOutputError)
Nivel 2: Parser de bloque Markdown (```json ... ```)
    ↓ (JSON sintácticamente malformado)
Nivel 3: Saneamiento con `jsonrepair` y validación con Zod
    ↓ (Falta bloque JSON)
Nivel 4: Parser heurístico de Markdown AST (Títulos -> pasos, `rutas` -> filesToTouch)
    ↓ (Inconsistencia total)
Nivel 5: Error tipado `PLAN_VALIDATION_FAILED` con preservación de `rawMarkdown` editable por el usuario
```

### 4.4 Reconexión SSE Estándar según RFC 8895 / WHATWG
En lugar de pasar un parámetro custom en la URL (`/stream?since=<seq>`), aprovechar el encabezado estándar:
- Cada evento enviado por el servidor incluye el campo `id: <seq>`.
- Al reconectarse automáticamente tras una micro-caída, el navegador envía el encabezado HTTP:
  ```http
  Last-Event-ID: 42
  ```
- El servidor lee `req.header('Last-Event-ID')` y reproduce los eventos desde ese `seq` sin requerir lógica personalizada en el cliente.

---

## 5. Matriz de Hardening por Fases

```mermaid
graph LR
  subgraph F0_F1 [F0-F1: Fundación]
    D1[Hono + Drizzle ORM]
    D2[pnpm + Turborepo]
    D3[RFC 8895 SSE Resync]
  end

  subgraph F2_F4 [F2-F4: Cognitivo y Build]
    D4[jsonrepair en Plan Parser]
    D5[Postgres Advisory Lock en Git]
    D6[Windows Job Objects / tree-kill]
  end

  subgraph F5_F8 [F5-F8: Calidad y Enjambre]
    D7[Hades ACL Circuit Breaker]
    D8[DAG Topological Sorter]
    D9[Disjoint File Wavefront Scheduler]
  end

  F0_F1 --> F2_F4 --> F5_F8
```

---

## 6. Conclusión

La arquitectura planificada para **SystemEpsilon** es técnica, ética y formalmente sólida. No requiere cambios de rumbo ni rediseños radicales. La adopción de las recomendaciones aquí documentadas (**segregación de puertos**, **Hono/Drizzle**, **DAG determinista**, **candados consultivos en Postgres** y **cadena de fallbacks en parsing**) blindará el sistema frente a los problemas habituales de concurrencia, asincronía y estabilidad de procesos en entornos Windows.

---

## 7. Resolución (adoptado por SystemEpsilon)

Tras revisar este análisis, el proyecto **adoptó** las siguientes propuestas y actualizó la documentación correspondiente:

| Propuesta (§) | Resolución | Reflejado en |
|---|---|---|
| Segregación de puertos ISP (§2.1) | **Adoptada** | [17](17-MODULARIDAD-Y-FRONTERAS.md) §3, [ADR-0016](adr/ADR-0016-puertos-segregados.md), [01](01-ARQUITECTURA.md) |
| Entidades ricas / invariantes (§2.2) | **Adoptada adaptada** a funciones puras y value objects (sin métodos mutables), manteniendo Zod para DTOs | [02](02-CONTRATOS-DE-DATOS.md) §11, [17](17-MODULARIDAD-Y-FRONTERAS.md) |
| Outbox / event log append-only (§2.3) | **Adoptada** | [06](06-BACKEND.md) §4.1, [18](18-DATABASE-SCHEMA.md), [ADR-0015](adr/ADR-0015-event-log-sse.md) |
| Hono (§3) | **Adoptada** (reemplaza Express) | [ADR-0012](adr/ADR-0012-hono-http.md), [06](06-BACKEND.md), [01](01-ARQUITECTURA.md) |
| Drizzle ORM (§3) | **Adoptada** | [ADR-0013](adr/ADR-0013-drizzle-orm.md), [06](06-BACKEND.md), [18](18-DATABASE-SCHEMA.md) |
| pnpm + Turborepo (§3) | **Adoptada** | [ADR-0014](adr/ADR-0014-pnpm-turborepo.md), [12](12-DEVOPS-Y-TESTING.md), [01](01-ARQUITECTURA.md) |
| `jsonrepair` (§3) | **Adoptada** (nivel 3 de la cadena de fallback) | [04](04-OPENCODE-DRIVER.md) §8 |
| Windows Job Objects / `tree-kill` (§3) | **Adoptada** | [08](08-SEGURIDAD-Y-AISLAMIENTO.md) §8, [20](20-OBSERVABILIDAD-Y-ERRORES.md) §9 |
| DAG + matriz de conflicto (§4.1) | **Adoptada** | [ADR-0017](adr/ADR-0017-dag-de-plan.md), [17](17-MODULARIDAD-Y-FRONTERAS.md) |
| Advisory locks + prune + backoff (§4.2) | **Adoptada** | [08](08-SEGURIDAD-Y-AISLAMIENTO.md) §2, [18](18-DATABASE-SCHEMA.md) |
| Cadena de fallback de 5 niveles (§4.3) | **Adoptada** | [04](04-OPENCODE-DRIVER.md) §8, [14](14-TRANSPORTE-OPENCODE.md) |
| `Last-Event-ID` RFC/WHATWG (§4.4) | **Adoptada** | [ADR-0015](adr/ADR-0015-event-log-sse.md), [06](06-BACKEND.md), [19](19-API-REFERENCE.md) |
| Circuit breaker Hades (§5) | **Adoptada** | [05](05-HADES-INTEGRACION.md) §5.1 |

**No adoptado / matizado:**
- **Entidades DDD con métodos mutables** → se prefirió el enfoque de **funciones puras de invariantes** (más testeable y coherente con la skill de diseño de módulos). El espíritu (invariantes en el dominio) se conserva.
- **SDK v2 embebido** no se adopta en el MVP (sigue en beta); se mantiene como evolución futura.

Todas las recomendaciones adoptadas respetan la [CONSTITUCIÓN](CONSTITUCION.md), en particular la **Ley 1 (keyless)**.

---
[← Observabilidad](20-OBSERVABILIDAD-Y-ERRORES.md) · [Índice](../README.md)
