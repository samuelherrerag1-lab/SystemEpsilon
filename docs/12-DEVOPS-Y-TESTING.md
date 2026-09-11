# 12 — DevOps y testing

## 1. Estructura del monorepo

```
SystemEpsilon/
├── package.json                 # pnpm + Turborepo (ADR-0014)
├── apps/
│   ├── api-server/
│   └── dashboard/
├── packages/
│   ├── contracts/               # @epsilon/contracts  (Zod)
│   ├── opencode-bridge/         # @epsilon/opencode-bridge
│   ├── hades-sdk/               # @epsilon/hades-sdk (ACL)
│   └── ui/                      # @epsilon/ui (tokens + primitivas)
├── config/
│   ├── providers.json
│   └── missions/
├── scripts/
│   └── smoke-opencode.ts        # F0
├── docs/
└── .epsilon/
    ├── worktrees/
    └── snapshots/
```

## 2. Comandos

```powershell
pnpm install                    # workspaces estrictos (ADR-0014)
pnpm dev                        # api (8790) + dashboard (5174) en paralelo
pnpm dev:api
pnpm dev:dashboard
pnpm typecheck                  # tsc --noEmit en todo el monorepo (turbo)
pnpm test                       # vitest (turbo)
pnpm build                      # build del dashboard
pnpm start                      # build + api
pnpm smoke:opencode             # F0: corrida de humo controlada
```

## 3. Estrategia de pruebas (pirámide)

| Nivel | Qué se prueba | Herramientas | Ejemplos |
|---|---|---|---|
| **Unitario (dominio)** | State machine, parser, políticas de gate, redacción | vitest | `plan-parser.spec.ts`, `state-machine.spec.ts` |
| **Contrato** | Esquemas Zod aceptan/rechazan payloads | vitest + zod | `contracts.spec.ts` |
| **Integración real** | Driver con binario OpenCode real; Hades real; Postgres real | vitest (sin mocks) | `opencode-cli.integration.ts` |
| **E2E (smoke)** | Flujo chat→plan→build→gate sobre un repo fixture | playwright (UI) + API | `e2e/smoke.spec.ts` |

**Principio:** el dominio se prueba con tests puros y deterministas; los adaptadores se prueban con sus dependencias reales (patrón `tests_reales/` de QA-solver).

## 4. Tests obligatorios de seguridad

- No-mutación de `plan` (hash antes/después).
- Rollback de build (forzado a fallar) incluyendo archivos ignorados.
- Path traversal rechazado.
- Redacción de secretos.
- Comando destructivo bloqueado.

## 5. Entorno

| Herramienta | Versión |
|---|---|
| Node | ≥20 (objetivo 22 LTS) |
| pnpm | workspaces estrictos + Turborepo |
| Postgres | Docker o `embedded-postgres` |
| OpenCode CLI | ≥1.18 |
| SystemHades | clon local en `:8787` |

`npm run dev` autogestiona Postgres (patrón Hades: Docker si está, embebido si no).

## 6. CI (futuro)

```yaml
# conceptual
steps:
  - npm ci
  - npm run typecheck
  - npm test
  - npm run build
  # smoke E2E opcional con Hades headless
```

Sin secretos en CI. Los tiers gratuitos no se usan en CI por defecto (para no quemar cuota).

## 7. Convenciones de código

- TypeScript strict; ESM; imports con alias `@epsilon/*`.
- Zod primero; no duplicar tipos.
- Dominio sin I/O.
- Commits: `feat:`, `fix:`, `docs:`, `chore:`, `refactor:`, `test:`.
- Un ADR por cambio de arquitectura.

## 8. Gestión de errores y logging

- Errores tipados en `domain/errors.ts`; el HTTP controller traduce a `ApiError`.
- Logger JSON con `traceId`/`runId`; redacción de secretos.
- Nunca `console.log` de payloads crudos con datos sensibles.

## 9. Documentación viva

- `docs/` versionado; cada fase actualiza su doc.
- `docs/OPENCODE_EVENT_SCHEMA.md` se regenera si cambia el CLI.
- `docs/adr/` inmutable (se reemplaza con supersede).

---
[← Riesgos](11-RIESGOS.md) · [Índice](../README.md) · [Siguiente: Glosario →](13-GLOSARIO.md)
