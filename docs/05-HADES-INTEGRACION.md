# 05 — Integración con Hades (compuerta de calidad)

> **Recomendación: Hades como SERVICIO EXTERNO tras una capa anticorrupción (ACL).** No absorber su código. Ver [ADR-0002](adr/ADR-0002-hades-servicio-externo.md).
>
> **Ley 1 (keyless):** Hades corre en modo heurístico determinista o con modelo local; Epsilon no configura ni almacena claves VLM de pago. Si se desea visión, se usa un modelo local (Ollama) o se mantiene el modo sin VLM.

## 1. La pregunta: ¿servicio externo o absorber?

| Criterio | Servicio externo ✅ | Absorber ❌ |
|---|---|---|
| Peso del repo | Epsilon liviano | Epsilon carga Playwright, Midscene, Postgres embebido, enjambre, UI → **pesado** |
| Acoplamiento | Bajo (contrato HTTP) | Alto (tipos y ciclo de vida compartidos) |
| Evolución | Independiente por vertiente | Cambios de Hades rompen Epsilon |
| Mantenibilidad | Responsabilidad clara | Dos productos en un repo |
| Velocidad inicial | Hay que arrancar 2 procesos | Todo en uno |
| Riesgo de "monolito" | Nulo | Alto |

**Tu preocupación ("que no se haga muy pesado a futuro") es correcta y es la razón principal.** Absorber metería toda la maquinaria de QA (navegadores, dependencias VLM, motor Postgres embebido) dentro de Epsilon y fusionaría dos ciclos de vida. Eso es exactamente el antipatrón "monolito distribuido disfrazado".

## 2. Decisión

```
┌───────────────────────┐        HTTP + SSE (contrato versionado)      ┌───────────────────────┐
│     SystemEpsilon     │ ───────────────────────────────────────────▶ │  SystemHades :8787     │
│  hades-bridge (ACL)   │ ◀─────────────────────────────────────────── │  swarm-qa-studio       │
└───────────────────────┘        runId correlacionado, gate          └───────────────────────┘
```

- Epsilon **nunca** importa código de Hades: solo habla por HTTP.
- `packages/hades-sdk` concentra la traducción Hades↔contratos de Epsilon (anti-corruption layer). Si Hades cambia, solo se toca el SDK.
- **Modo sidecar opcional:** `HADES_MANAGED=true` permite que `epsilon-api` arranque/detenga Hades como proceso hijo (patrón `project-manager` de Hades). Default `false` (se asume ya corriendo).

## 3. Contrato de integración (versión 1)

| Capacidad Epsilon | Endpoint Hades | Notas |
|---|---|---|
| Salud | `GET /api/health` | chequeo previo obligatorio |
| Validar proyecto | `POST /api/projects/validate` | reuso del `project-manager` |
| Lanzar auditoría | `POST /api/runs` | body: `{ missionId, targetUrl, projectPath, personas, chaos }` → `{ jobId, streamUrl }` |
| Stream de progreso | `GET /api/runs/:id/stream` | SSE: `pending`/`snapshot`/`job`/`done` |
| Resultado | `GET /api/runs/:id` | `healthScore`, `completionRate`, `findings`, `strictVerdict`, `steps` |
| Handoff | `GET /api/runs/:id/handoff` | `AGENT_FIX_PROMPT.md` + evidencia |
| Auto-corrección Hades | `POST /api/runs/:id/heal` | opción `autoReaudit` |
| Doc-sync | `POST /api/runs/:id/sync-docs` | actualiza `AUDIT_HEALTH.md` / `SYSTEM_TOPOLOGY.md` |

**Correlación:** `QualityGateResult.conductorRunId` ↔ `AgentRun.runId` de Epsilon; `QualityGateResult.hadesRunId` ↔ run de Hades. Persistidos juntos.

## 4. Flujo de certificación

```mermaid
sequenceDiagram
  participant API as epsilon-api
  participant SDK as hades-sdk (ACL)
  participant H as Hades :8787
  API->>SDK: certify(projectPath, missionId)
  SDK->>H: GET /api/health
  SDK->>H: POST /api/runs
  H-->>SDK: { jobId, streamUrl }
  SDK->>H: GET /api/runs/:id/stream (SSE)
  H-->>SDK: snapshot/job events → bus Epsilon
  H-->>SDK: done
  SDK->>H: GET /api/runs/:id
  H-->>SDK: RunResult(healthScore, findings, …)
  SDK-->>API: QualityGateResult(passed = score >= threshold)
  alt no aprobado
    API->>H: GET /api/runs/:id/handoff
    API->>API: build de auto-corrección (heal)
  end
```

## 5. Politica de degradación (honestidad técnica)

| Situación | Comportamiento |
|---|---|
| Hades no responde | Build se marca **"ejecutado, no certificado"**; nunca se reporta éxito validado |
| Hades responde pero run falla | `QualityGateResult` con `passed=false` y causa; ofrece reintentar |
| Score < umbral | Se entra al bucle de auto-corrección (máx. N) |
| Tras N intentos sigue < umbral | Se detiene y se entrega el paquete de evidencia al humano |

### 5.1 Circuit breaker (ACL)

El cliente `@epsilon/hades` implementa un **cortacircuitos**: tras K fallos/errores consecutivos de connect o 5xx, deja de intentar durante un periodo de enfriamiento y reporta "compuerta no disponible". Esto evita que un Hades caído bloquee o retrase el build (resiliencia operativa, `docs/21` §5).

| Estado | Comportamiento |
|---|---|
| Cerrado | Se invoca Hades normalmente |
| Abierto | Se salta la llamada; run "no certificado"; se reintenta tras el enfriamiento |
| Semi-abierto | Una llamada de prueba; si funciona, se cierra |

## 6. Umbral y bucle

- `QUALITY_THRESHOLD=85` (configurable).
- `QUALITY_MAX_ATTEMPTS=3` (configurable).
- **Corte por estancamiento:** si el score no mejora entre intentos, se detiene aunque queden intentos.
- Cada intento se persiste para comparativa (nuevos/resueltos/persistentes, patrón QA-solver).

## 7. Componentes de UI compartidos

`SwarmTree`, `DimensionalPanel`, `StrictVerdictPanel`, `IssueCard`, `StatusBadge` viven hoy en `SystemHades/apps/dashboard/src/components`. Opciones:

| Opción | Veredicto |
|---|---|
| Copiar a `@epsilon/ui` con atribución | Rápido, sin acoplamiento de build |
| Publicar `@hades/ui` y consumir | Requiere refactor en Hades |
| Consumir Hades como iframe | Rechazado (rompe el diseño integrado) |

**Recomendado:** copiar a `packages/ui` en F5, adaptando a los tokens de Epsilon.

## 8. Seguridad

- Bind a loopback (`127.0.0.1`) ambos servicios.
- Si Hades y Epsilon corren en máquinas distintas: HMAC compartido (patrón SystemZeus: `HMAC_SHA256`, `timingSafeEqual`, ventana ±5 min).
- Hades recibe `projectPath` → validar contra allowlist de rutas raíz permitidas.

## 9. Evolución

- Si más adelante se necesita acoplamiento fino, se puede **extraer** el enjambre como librería, pero solo cuando exista una razón medida (no por anticipado).
- La ACL garantiza que ese cambio no toca el dominio de Epsilon.

---
[← OpenCode Driver](04-OPENCODE-DRIVER.md) · [Índice](../README.md) · [Siguiente: Backend →](06-BACKEND.md)
