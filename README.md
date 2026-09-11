# SystemEpsilon

> Consola de Dirección de Software — un **AI Tech Lead & Conductor** que separa el plano cognitivo del plano ejecutor: tú hablas en lenguaje natural, el sistema especifica, planea, ejecuta y certifica.

[![Repo](https://img.shields.io/badge/GitHub-SystemEpsilon-181717)](https://github.com/samuelherrerag1-lab/SystemEpsilon)
![Keyless](https://img.shields.io/badge/model%20access-OpenCode%20only-blue)
![Free](https://img.shields.io/badge/cost-%240%20marginal-success)

| Campo | Valor |
|---|---|
| **Nombre** | SystemEpsilon |
| **Codename** | `epsilon` |
| **Repositorio** | https://github.com/samuelherrerag1-lab/SystemEpsilon (privado) |
| **Estado** | F1–F6 implementados; UI alineada al `Mockup.html` |
| **Regla suprema** | [CONSTITUCIÓN](docs/CONSTITUCION.md): gratuita, keyless, sin monolitos, planos separados |

---

## Leyes supremas (resumen)

1. **Gratuidad total y keyless** — Epsilon no guarda claves; todo modelo pasa por OpenCode, única superficie que puede usar APIs de pago.
2. **Separación de planos** — planificar no muta; solo el builder muta, aislado.
3. **Sin monolitos** — módulos profundos y fronteras explícitas.
4. **Contratos primero, certificación independiente, honestidad técnica.**

Detalle completo en [CONSTITUCIÓN](docs/CONSTITUCION.md).

---

## Mapa de documentación

| # | Documento | Contenido |
|---|---|---|
| — | [CONSTITUCIÓN](docs/CONSTITUCION.md) | Leyes supremas inviolables |
| 00 | [Visión](docs/00-VISION.md) | Problema, visión, principios, métricas |
| 01 | [Arquitectura](docs/01-ARQUITECTURA.md) | Contexto, contenedores, hexagonal, flujos |
| 02 | [Contratos de datos](docs/02-CONTRATOS-DE-DATOS.md) | Esquemas Zod únicos |
| 03 | [Modelos y Agentes](docs/03-MODELOS-Y-AGENTES.md) | Proveedores, roles, enjambre, MVP mono-agente |
| 04 | [OpenCode Driver](docs/04-OPENCODE-DRIVER.md) | CLI real, `--agent`, eventos |
| 05 | [Integración Hades](docs/05-HADES-INTEGRACION.md) | Servicio externo + ACL, certificación |
| 06 | [Backend](docs/06-BACKEND.md) | Módulos, endpoints, SSE, persistencia |
| 07 | [Frontend / Dashboard](docs/07-FRONTEND-DASHBOARD.md) | 3 paneles, componentes, tokens |
| 08 | [Seguridad y aislamiento](docs/08-SEGURIDAD-Y-AISLAMIENTO.md) | Worktree + snapshot, permisos, rollback |
| 09 | [Skills y extensibilidad](docs/09-SKILLS-Y-EXTENSIBILIDAD.md) | Puertos y extensión |
| 10 | [Roadmap y fases](docs/10-ROADMAP-Y-FASES.md) | F0–F8 con criterios de salida |
| 11 | [Riesgos](docs/11-RIESGOS.md) | Registro de riesgos |
| 12 | [DevOps y testing](docs/12-DEVOPS-Y-TESTING.md) | Comandos, estrategia de pruebas |
| 13 | [Glosario](docs/13-GLOSARIO.md) | Lenguaje ubicuo |
| 14 | [Transporte OpenCode](docs/14-TRANSPORTE-OPENCODE.md) | Servidor/SDK, permisos, structured output |
| 15 | [Hot-swap de modelos](docs/15-MODEL-REGISTRY-HOTSWAP.md) | Registro keyless y cambio en caliente |
| 16 | [Agentes y Skills](docs/16-AGENTES-Y-SKILLS.md) | Agentes propios + SKILL.md |
| 17 | [Modularidad y fronteras](docs/17-MODULARIDAD-Y-FRONTERAS.md) | Módulos profundos, anti-monolito |
| 18 | [Base de datos](docs/18-DATABASE-SCHEMA.md) | Esquema Postgres (DDL) |
| 19 | [Referencia API](docs/19-API-REFERENCE.md) | Endpoints y estados |
| 20 | [Observabilidad](docs/20-OBSERVABILIDAD-Y-ERRORES.md) | Logs, errores, auditoría |
| 21 | [Análisis de robustez (Antigravity)](docs/21-ANALISIS-DE-ROBUSTEZ-Y-PROPUESTAS-TECNOLOGICAS.md) | Propuestas tecnológicas y hardening |
| 22 | [Vault & Graphiti](docs/22-VAULT-Y-GRAPHITI.md) | Grafo de conocimiento (Obsidian/Graphiti) |
| 23 | [Herramientas, MCP y conocimiento](docs/23-HERRAMIENTAS-MCP-Y-CONOCIMIENTO.md) | MCP/plugins/custom tools catalogo (keyless) |
| 24 | [Auditoría, mejoras y roadmap](docs/24-MEJORAS-Y-ROADMAP.md) | Bugs visuales, mejoras arquitectónicas y backlog |
| 25 | [Remediación QA (Antigravity)](docs/25-REMEDIACION-QA.md) | Hallazgos del informe y qué se implementó |
| — | [Sonda F0 de OpenCode](docs/OPENCODE_F0_PROBE.md) | Evidencia real del ejecutor (agentes, errores) |
| — | [Esquema de eventos](docs/OPENCODE_EVENT_SCHEMA.md) | JSON de OpenCode (`--format json`) |

### Decisiones arquitectónicas (ADR)

| ADR | Decisión |
|---|---|
| [0001](docs/adr/ADR-0001-nombre-y-posicion.md) | Nombre `SystemEpsilon` y proyecto independiente |
| [0002](docs/adr/ADR-0002-hades-servicio-externo.md) | Hades como servicio externo tras ACL |
| [0003](docs/adr/ADR-0003-plan-build-via-agent.md) | Plan/Build vía `--agent`, no `--mode` |
| [0004](docs/adr/ADR-0004-postgres-persistencia.md) | Postgres como única fuente de verdad |
| [0005](docs/adr/ADR-0005-aislamiento-build.md) | Aislamiento: worktree + snapshot |
| [0006](docs/adr/ADR-0006-swarm-multimodelo.md) | Multi-modelo preparado; MVP mono-agente |
| [0007](docs/adr/ADR-0007-gratuidad-y-keyless.md) | **Ley: gratuidad total y keyless** |
| [0008](docs/adr/ADR-0008-transporte-opencode-servidor.md) | Servidor/SDK primario + fallback CLI |
| [0009](docs/adr/ADR-0009-agentes-propios.md) | Agentes propios basados en los nativos |
| [0010](docs/adr/ADR-0010-arquitecto-via-opencode.md) | Arquitecto vía OpenCode (keyless) |
| [0011](docs/adr/ADR-0011-modularidad-y-fronteras.md) | Módulos profundos y fronteras |
| [0012](docs/adr/ADR-0012-hono-http.md) | Servidor HTTP con Hono |
| [0013](docs/adr/ADR-0013-drizzle-orm.md) | Persistencia con Drizzle ORM |
| [0014](docs/adr/ADR-0014-pnpm-turborepo.md) | Monorepo pnpm + Turborepo |
| [0015](docs/adr/ADR-0015-event-log-sse.md) | Event log append-only + `Last-Event-ID` |
| [0016](docs/adr/ADR-0016-puertos-segregados.md) | Puertos segregados (ISP) |
| [0017](docs/adr/ADR-0017-dag-de-plan.md) | Validación DAG del plan + wavefront |
| [0018](docs/adr/ADR-0018-epsilon-construye-hades-entrante.md) | **Epsilon construye; Hades se desacopla y se inversa (QA entrante)** |

---

## Relación con el ecosistema

```
SystemEpsilon  ──usa──────▶  OpenCode (CLI/servidor)        [única superficie con modelos; keyless]
SystemEpsilon  ──verifica─▶  Compuerta interna (Epsilon)    [typecheck/test/build; sin Hades]
SystemEpsilon  ◀──QA───────  SystemHades (Swarm-QA :8787)   [entrante, OPCIONAL, diferido — ADR-0018]
SystemEpsilon  ──aprende──▶  SystemZeus (hexagonal + tokens)
SystemEpsilon  ──aprende──▶  Cerebro-de-Agentes (Zod, gobernanza, worktrees)
SystemEpsilon  ──futuro───▶  QA-solver (compuerta alternativa de código)
```

---

*Documento vivo. No se ha escrito código de producción todavía.*
