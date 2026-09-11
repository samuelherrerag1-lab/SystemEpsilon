# 05 — Hades: QA entrante y desacoplado (diferido)

> **Cambio de arquitectura (ADR-0018):** Epsilon es dueño de la construcción y **funciona solo**. Hades se **desacopla y se difiere**. Cuando se conecte, la relación se **invierte**: Hades produce su QA y lo **envía a Epsilon**; el humano revisa, aprueba y ordena ejecutar desde Epsilon.
>
> **Ley 1 (keyless):** nada de esto introduce claves en Epsilon. Hades, si corre, usa su modo keyless/heurístico o modelo local.

## 1. Principio

| Plano | Responsable |
|---|---|
| **Construir** (plan, build, verificar, corregir) | **Epsilon** (con OpenCode) |
| **Auditar** (UX/runtime, hallazgos, score) | **Hades** (opcional, externo) |
| **Decidir** (revisar/aprobar/ordenar) | **Humano**, en Epsilon |

Hades **no** invoca a Epsilon, **no** lanza builds y **no** es requisito para que Epsilon arranque o funcione.

## 2. Compuerta por defecto: interna

Epsilon verifica sus propios builds con `InternalVerificationGate` (`@epsilon/verification`):

- Ejecuta los scripts disponibles del proyecto (`typecheck`, `test`, `build`) dentro del aislamiento.
- Score = proporción de scripts que pasan × 100.
- Endpoint: `POST /api/builds/:runId/verify`.
- **No** requiere Hades ni red. Es la compuerta del modo autónomo.

## 3. Integración futura con Hades (entrante)

Hades envía su resultado de auditoría a Epsilon:

```http
POST /api/qa/intake
{
  "source": "hades",
  "sourceRunId": "hades-abc123",
  "projectId": "<uuid> | projectRootPath": "C:\\ruta",
  "healthScore": 62,
  "threshold": 85,
  "dimensions": { "architecture": 70, "visual": 55, "feedback": 60, "accessibility": 63 },
  "findings": [ { "id": "F-1", "severity": "blocker", "title": "...", "surface": "checkout" } ],
  "summary": "El enjambre detectó fallos de persistencia"
}
```

- Epsilon lo persiste como `QaReport` con estado `pending_review`.
- El humano lo **revisa** en el dashboard y **aprueba/rechaza**.
- Tras aprobar, Epsilon **ejecuta** la corrección con OpenCode (build/heal) y la **visualiza**.

### Endpoints de QA

| Método | Ruta | Descripción |
|---|---|---|
| POST | `/api/qa/intake` | Hades (u otra fuente) envía QA |
| GET | `/api/qa/reports` | Lista de reportes (`?projectId=`) |
| GET | `/api/qa/reports/:id` | Detalle |
| POST | `/api/qa/reports/:id/approve` | Aprobar (habilita ejecución) |
| POST | `/api/qa/reports/:id/reject` | Rechazar |
| POST | `/api/qa/reports/:id/execute` | Ejecutar corrección desde Epsilon (crea un run `heal` y lo transmite) |

### `QaReport`

```ts
{
  id, projectId?, source: 'hades' | 'internal', sourceRunId?,
  healthScore, threshold, dimensions, findings[],
  summary, status: 'pending_review' | 'approved' | 'rejected' | 'executed',
  createdAt, updatedAt
}
```

## 4. Qué se conserva de `@epsilon/hades`

- El paquete se mantiene como **adaptador de intake** (mapear el formato de Hades a `QaReport`) y como **cliente de lectura** por si se quiere consultar su API.
- Ya **no** es la compuerta por defecto ni se invoca automáticamente.
- El circuit breaker sigue siendo útil para proteger las llamadas *si* se decide leer de Hades.

## 5. Modo sidecar

- Ya **no** es necesario para operar. Si más adelante se quiere, `HADES_MANAGED=true` permitiría que Epsilon arranque Hades como proceso hijo (patrón `project-manager`), gestionando únicamente sus propios PIDs.
- Por defecto: **desactivado**.

## 6. Política de degradación (honestidad)

| Situación | Comportamiento |
|---|---|
| Hades nunca se conectó | Epsilon opera normal; verificación interna decide |
| QA entrante con score < umbral | `QaReport` `pending_review`; el humano decide |
| Sin revisión | Epsilon no ejecuta correcciones basadas en QA externo |
| Verificación interna falla | `QualityGateResult` con `passed=false`; se muestra al humano |

> Nunca se declara éxito sin verificación (Ley 6 / Ley 8).

## 7. Evolución

- El bucle de auto-corrección (F6) es **interno de Epsilon**: verificar → si falla, generar corrección con OpenCode → re-verificar.
- Hades, cuando exista, aporta los **hallazgos iniciales** que disparan ese bucle tras la aprobación humana.

---
[← OpenCode Driver](04-OPENCODE-DRIVER.md) · [Índice](../README.md) · [Siguiente: Backend →](06-BACKEND.md)
