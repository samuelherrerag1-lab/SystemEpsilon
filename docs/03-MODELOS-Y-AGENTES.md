# 03 — Modelos y Agentes

> **Decisión:** el MVP usa **un solo agente** (OpenCode Zen free). La arquitectura se diseña **desde ya** para evolucionar a un enjambre multi-modelo sin reescribir el núcleo. Ver [ADR-0006](adr/ADR-0006-swarm-multimodelo.md).
>
> **Ley 1 (keyless):** Epsilon **no almacena claves** de proveedores. Solo referencia identificadores `provider/model`; las credenciales y la cuota viven en OpenCode. El cambio de modelo en caliente se detalla en [15 — Hot-swap](15-MODEL-REGISTRY-HOTSWAP.md).

## 1. Objetivo

Convertir a Epsilon en un *Tech Lead* que dirige un **equipo** de modelos, no un prompt solitario. El equipo debe ser:
- **Más rápido:** trabajo en paralelo donde se pueda.
- **Más robusto:** roles especializados y verificación cruzada.
- **Sin conflicto de cuota:** proveedores/modelos distintos para no chocar en rate limits.

## 2. Proveedores (registro)

| `providerId` | Origen | Tier | Uso previsto | Notas |
|---|---|---|---|---|
| `opencode-zen` | OpenCode Zen | free | Arquitecto + Planner + Builder MVP | Tier contribuidor gratuito; ya cableado en SystemHades (`zenConfig`) |
| `opencode-go` | OpenCode Go | free/paid | Verificador / Builder secundario | Evita colisión con Zen |
| `tokenrouter` | TokenRouter | free | Workers en paralelo (GLM-5.2 Free) | Cuota independiente de Zen/Go |
| `ollama` | Local | local | Tareas pequeñas deterministas / embeddings | Nunca decide alcance; solo ejecuta |

> Los IDs de modelo exactos **no se codifican**: se resuelven con `opencode models <provider>` y se guardan en config. Epsilon referencia `provider/model` como string validado contra el registro (`ProviderConfigSchema`).

## 3. Registro de proveedores y enlaces de rol

```ts
// packages/contracts — implementado; los valores viven en config/providers.json
RoleBinding[] = [
  { role: 'architect',  providerId: 'opencode-zen', model: 'opencode/<free-model>' },
  { role: 'planner',    providerId: 'opencode-zen', model: 'opencode/<free-model>', agent: 'plan' },
  { role: 'builder',    providerId: 'opencode-zen', model: 'opencode/<free-model>', agent: 'build' },
  // MVP: verifier = Hades (no consume cuota de modelo)
];
```

**Regla de no-conflicto:** un enjambre nunca asigna dos roles concurrentes al mismo proveedor si su `rateLimitRpm` puede saturarse; el planificador de roles respeta `rateLimitRpm` y elige proveedores distintos para roles que corren en paralelo.

## 4. Roles del equipo

| Rol | Responsabilidad | Agente OpenCode | Salida |
|---|---|---|---|
| **Architect** | Entrevista y Spec formal | — (chat LLM) | `TechnicalSpec` |
| **Planner** | Estrategia y descomposición | `plan` (read-only) | `ExecutionPlan` |
| **Builder** | Aplicar cambios | `build` | `AgentRun` + diffs |
| **Verifier** | Certificación independiente | Hades (runtime) / `plan`-like revisor (código) | `QualityGateResult` |
| **Documenter** | Doc-sync del resultado | `build` (acotado) o skill | `AUDIT_HEALTH.md`, changelog |

## 5. Evolución en 3 niveles

### Nivel 0 — MVP (mono-agente)
```
Usuario → Architect(Zen) → Planner(Zen) → [aprobación] → Builder(Zen) → Hades
```
Sin paralelismo. Un proveedor. Cero conflictos por construcción.

### Nivel 1 — Equipo secuencial multi-proveedor
```
Planner(Zen) → Builder A(Zen) → Builder B(GLSL-5.2 vía tokenrouter) [pasos independientes] → Hades
```
Reparto por **pasos del plan** con `dependsOn` vacío. Cada Builder corre en su propio worktree.

### Nivel 2 — Enjambre (fan-out / fan-in)
```
                    ┌─ Builder W1 (tokenrouter · worktree 1) ─┐
Planner → partición ├─ Builder W2 (opencode-go · worktree 2) ┼─► Integrador → Hades → bucle
                    └─ Builder W3 (tokenrouter · worktree 3) ─┘
```
- **Fan-out:** el planificador particiona pasos independientes en `WorkPacket`s.
- **Ejecución:** N procesos OpenCode aislados (worktree propio).
- **Fan-in:** un **Integrador** (Builder dedicado) fusiona ramas y resuelve conflictos.
- **Verificador:** Hades audita el resultado integrado.

## 6. Modelo conceptual del enjambre (a nivel arquitectura)

```ts
export interface WorkPacket {
  id: string;
  runId: string;
  role: 'builder';
  providerId: string;
  model: string;
  stepIds: string[];          // pasos del plan asignados
  isolationRef: string;       // worktree
  dependsOn: string[];        // otros packets
}

export interface SwarmPlan {
  coordinatorRunId: string;
  packets: WorkPacket[];
  integrationStrategy: 'sequential' | 'merge-branch';
}
```

> El contrato `WorkPacket`/`SwarmPlan` se especifica ahora pero **no se implementa** hasta el Nivel 1. Así el núcleo (puertos segregados `ModelCatalogPort`/`PlanningAgentPort`/`ExecutionAgentPort` e `IsolationPort`) no cambia al escalar.

## 7. Reglas de convivencia (anti-conflicto)

| Regla | Detalle |
|---|---|
| **Aislamiento físico** | Cada worker muta su propio worktree; nunca comparten working dir |
| **Sin solapamiento de archivos** | El particionador agrupa pasos por `filesToTouch`; si dos packets tocan el mismo archivo → se serializan o se fusionan en uno |
| **Proveedores disjuntos** | Workers concurrentes usan `providerId` distintos para no agotar una cuota |
| **Backpressure** | Máximo global de procesos OpenCode vivos (`EPSILON_MAX_WORKERS`, default 1 en MVP) |
| **Merge determinista** | El Integrador corre solo cuando todos los `dependsOn` terminan; usa `git merge` + resolución asistida |
| **Presupuesto** | Límite de tokens/llamadas por sesión; al exceder, se detiene y se reporta |
| **Kill switch** | Un worker que excede timeout o bucle se mata con `tree-kill` (o Windows Job Object) |

## 8. Selección de modelo por tarea

| Tarea | Criterio | Candidato |
|---|---|---|
| Entrevista/spec (razonamiento de producto) | Calidad de razonamiento | Zen free |
| Plan (lectura de repo) | Contexto largo + herramientas | Zen free (agente `plan`) |
| Build paso a paso | Herramientas + edición confiable | Zen free (MVP) → GLM-5.2 (paralelo) |
| Verificación runtime | No es modelo: navegador + VLM | Hades (Qwen3-VL u otro) |
| Tareas pequeñas locales | Coste cero, sin razonamiento de alcance | Ollama |

## 9. Configuración

`config/providers.json`:
```json
{
  "providers": [
    { "id": "opencode-zen", "label": "OpenCode Zen", "tier": "free", "enabled": true },
    { "id": "opencode-go",  "label": "OpenCode Go",  "tier": "free", "enabled": false },
    { "id": "tokenrouter",  "label": "TokenRouter GLM-5.2 Free", "tier": "free", "enabled": false },
    { "id": "ollama",       "label": "Ollama local", "tier": "local", "enabled": false }
  ],
  "roles": [
    { "role": "architect", "providerId": "opencode-zen", "model": "opencode/CHANGEME" },
    { "role": "planner",   "providerId": "opencode-zen", "model": "opencode/CHANGEME", "agent": "plan" },
    { "role": "builder",   "providerId": "opencode-zen", "model": "opencode/CHANGEME", "agent": "build" }
  ]
}
```

---
[← Contratos](02-CONTRATOS-DE-DATOS.md) · [Índice](../README.md) · [Siguiente: OpenCode Driver →](04-OPENCODE-DRIVER.md)
