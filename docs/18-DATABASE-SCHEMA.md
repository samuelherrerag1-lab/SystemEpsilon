# 18 — Esquema de base de datos

> Postgres (ADR-0004). Única fuente de verdad. `JSONB` para estructuras, columnas tipadas para consultas. Keyless (Ley 1): ninguna columna almacena claves de proveedor.

## 1. Diagrama de entidades

```mermaid
erDiagram
  projects ||--o{ chat_sessions : tiene
  chat_sessions ||--o{ chat_messages : contiene
  chat_sessions ||--o| specs : produce
  specs ||--o{ plans : origina
  projects ||--o{ agent_runs : ejecuta
  plans ||--o{ agent_runs : ejecuta
  agent_runs ||--o{ stream_events : emite
  agent_runs ||--o{ quality_gates : certifica
  projects ||--o{ qa_reports : recibe
  projects ||--o{ decisions : registra
  projects ||--o{ settings : configura
```

## 2. DDL (referencia)

```sql
CREATE TABLE projects (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  root_path     text NOT NULL UNIQUE,
  is_git_repo   boolean NOT NULL DEFAULT false,
  detected_stack text[] NOT NULL DEFAULT '{}',
  default_branch text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE chat_sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase       text NOT NULL DEFAULT 'DISCOVERY',   -- DISCOVERY|SPEC_READY|EXECUTION
  agent       text NOT NULL,                        -- epsilon-architect
  model       text,                                 -- provider/model (identificador, no clave)
  title       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE chat_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  role        text NOT NULL,                        -- user|architect|system
  content     text NOT NULL,
  phase       text NOT NULL,
  spec_candidate boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE specs (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
  project_id  uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title       text NOT NULL,
  problem     text NOT NULL,
  acceptance  jsonb NOT NULL,                       -- AcceptanceCriterion[]
  data_contracts jsonb NOT NULL DEFAULT '[]',
  edge_cases  jsonb NOT NULL DEFAULT '[]',
  out_of_scope jsonb NOT NULL DEFAULT '[]',
  open_questions jsonb NOT NULL DEFAULT '[]',
  raw_markdown text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE plans (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  spec_id      uuid NOT NULL REFERENCES specs(id) ON DELETE CASCADE,
  project_id   uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  summary      text NOT NULL,
  risks        jsonb NOT NULL DEFAULT '[]',
  steps        jsonb NOT NULL,                      -- PlanStep[]
  raw_markdown text NOT NULL DEFAULT '',
  generated_by text NOT NULL,                       -- provider/model
  edited_by_user  boolean NOT NULL DEFAULT false,
  approved_by_user boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE agent_runs (
  run_id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind         text NOT NULL,                       -- plan|build|heal
  project_id   uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  plan_id      uuid REFERENCES plans(id) ON DELETE SET NULL,
  agent        text NOT NULL,
  model        text,
  session_id   text,                                -- session id de OpenCode
  phase        text NOT NULL,                       -- queued|isolating|running|completed|failed
  isolation    jsonb NOT NULL,                      -- {strategy, ref, snapshotId, baseCommit}
  modified_files text[] NOT NULL DEFAULT '{}',
  prompt       text,                                -- prompt enviado (para auditoría)
  exit_code    integer,
  started_at   timestamptz NOT NULL DEFAULT now(),
  finished_at  timestamptz
);

CREATE SEQUENCE stream_events_seq;
CREATE TABLE stream_events (
  id         bigserial PRIMARY KEY,
  run_id     uuid NOT NULL REFERENCES agent_runs(run_id) ON DELETE CASCADE,
  seq        bigint NOT NULL DEFAULT nextval('stream_events_seq'),
  type       text NOT NULL,
  payload    jsonb NOT NULL,
  at         timestamptz NOT NULL DEFAULT now(),
  UNIQUE (run_id, seq)
);

CREATE TABLE quality_gates (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  build_run_id uuid NOT NULL REFERENCES agent_runs(run_id) ON DELETE CASCADE,
  hades_run_id text NOT NULL,
  health_score integer NOT NULL,
  threshold    integer NOT NULL DEFAULT 85,
  passed       boolean NOT NULL,
  dimensions   jsonb NOT NULL,
  findings     jsonb NOT NULL DEFAULT '[]',
  attempt      integer NOT NULL DEFAULT 1,
  reaudit_run_id text,
  handoff_path text,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE model_catalog (
  provider_id text NOT NULL,
  model_id    text NOT NULL,
  label       text,
  tier        text,                                  -- free|paid|local
  connected   boolean NOT NULL DEFAULT false,
  refreshed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (provider_id, model_id)
);

CREATE TABLE role_bindings (
  role        text PRIMARY KEY,                      -- architect|planner|builder|verifier|documenter
  agent       text,
  provider_id text NOT NULL,
  model_id    text NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE settings (
  key        text PRIMARY KEY,
  value      jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE decisions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
  run_id     uuid REFERENCES agent_runs(run_id) ON DELETE SET NULL,
  title      text NOT NULL,
  rationale  text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE schema_migrations (
  version    text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
```

## 3. Índices

```sql
CREATE INDEX idx_sessions_project     ON chat_sessions(project_id);
CREATE INDEX idx_messages_session     ON chat_messages(session_id, created_at);
CREATE INDEX idx_plans_project        ON plans(project_id, created_at DESC);
CREATE INDEX idx_runs_project         ON agent_runs(project_id, started_at DESC);
CREATE INDEX idx_runs_phase           ON agent_runs(phase);
CREATE INDEX idx_events_run_seq       ON stream_events(run_id, seq);
CREATE INDEX idx_gates_build          ON quality_gates(build_run_id);
CREATE INDEX idx_catalog_connected    ON model_catalog(connected);
```

## 4. Reglas de datos

| Regla | Motivo |
|---|---|
| Nunca una columna de API key/token de proveedor | Ley 1 |
| `prompt` se guarda con secretos redactados | Ley 8 / seguridad |
| `model` guarda solo `provider/model` | Keyless |
| `stream_events` es opcional (retención configurable) | volumen |
| `decisions` alimenta la memoria del sistema | Ley 11 |
| `stream_events` usa `seq` de secuencia de Postgres | Reanudación SSE por `Last-Event-ID` sin lógica cliente (ADR-0015) |
| Acceso vía **Drizzle ORM** (tipado) | ADR-0013 |
| Creación/borrado de worktrees bajo **advisory lock** por proyecto | Evita `index.lock`/`EBUSY` en Windows (ADR-0011/08) |
| Borrado en cascada por proyecto | limpieza |

## 5. Retención

- `stream_events`: configurable (`EVENTS_RETENTION_DAYS`, default 30) o deshabilitado.
- Snapshots `.epsilon/snapshots/<runId>`: se podan al descartar el run.
- Worktrees: se eliminan al integrar o descartar.

## 6. Migraciones

- SQL plano versionado en `packages/persistence/migrations/`.
- Auto-migración al arrancar.
- `embedded-postgres` como fallback keyless sin Docker (patrón SystemHades).

---
[← Modularidad](17-MODULARIDAD-Y-FRONTERAS.md) · [Índice](../README.md) · [Siguiente: Referencia API →](19-API-REFERENCE.md)
