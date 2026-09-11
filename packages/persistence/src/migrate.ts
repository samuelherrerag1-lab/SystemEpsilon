import type pg from 'pg';

/** DDL idempotente (docs/18). Keyless: sin columnas de credenciales. */
const STATEMENTS: string[] = [
  `CREATE EXTENSION IF NOT EXISTS pgcrypto`,
  `CREATE SEQUENCE IF NOT EXISTS stream_events_seq`,
  `CREATE TABLE IF NOT EXISTS projects (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     name text NOT NULL,
     root_path text NOT NULL UNIQUE,
     is_git_repo boolean NOT NULL DEFAULT false,
     detected_stack jsonb NOT NULL DEFAULT '[]',
     default_branch text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS chat_sessions (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     phase text NOT NULL DEFAULT 'DISCOVERY',
     agent text NOT NULL,
     model text,
     title text,
     opencode_session_id text,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS chat_messages (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
     role text NOT NULL,
     content text NOT NULL,
     phase text NOT NULL,
     spec_candidate boolean NOT NULL DEFAULT false,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS specs (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     session_id uuid NOT NULL REFERENCES chat_sessions(id) ON DELETE CASCADE,
     project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     title text NOT NULL,
     problem text NOT NULL,
     acceptance jsonb NOT NULL DEFAULT '[]',
     data_contracts jsonb NOT NULL DEFAULT '[]',
     edge_cases jsonb NOT NULL DEFAULT '[]',
     out_of_scope jsonb NOT NULL DEFAULT '[]',
     open_questions jsonb NOT NULL DEFAULT '[]',
     raw_markdown text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS plans (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     spec_id uuid NOT NULL REFERENCES specs(id) ON DELETE CASCADE,
     project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     summary text NOT NULL,
     risks jsonb NOT NULL DEFAULT '[]',
     steps jsonb NOT NULL,
     raw_markdown text NOT NULL DEFAULT '',
     generated_by text NOT NULL,
     edited_by_user boolean NOT NULL DEFAULT false,
     approved_by_user boolean NOT NULL DEFAULT false,
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS agent_runs (
     run_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     kind text NOT NULL,
     project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
     plan_id uuid REFERENCES plans(id) ON DELETE SET NULL,
     agent text NOT NULL,
     model text,
     session_id text,
     phase text NOT NULL,
     isolation jsonb NOT NULL,
     modified_files jsonb NOT NULL DEFAULT '[]',
     prompt text,
     exit_code integer,
     started_at timestamptz NOT NULL DEFAULT now(),
     finished_at timestamptz
   )`,
  `CREATE TABLE IF NOT EXISTS stream_events (
     id bigserial PRIMARY KEY,
     run_id uuid NOT NULL REFERENCES agent_runs(run_id) ON DELETE CASCADE,
     seq bigint NOT NULL DEFAULT nextval('stream_events_seq'),
     type text NOT NULL,
     payload jsonb NOT NULL,
     at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS quality_gates (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     build_run_id uuid NOT NULL REFERENCES agent_runs(run_id) ON DELETE CASCADE,
     hades_run_id text NOT NULL,
     health_score integer NOT NULL,
     threshold integer NOT NULL DEFAULT 85,
     passed boolean NOT NULL,
     dimensions jsonb NOT NULL,
     findings jsonb NOT NULL DEFAULT '[]',
     attempt integer NOT NULL DEFAULT 1,
     reaudit_run_id text,
     handoff_path text,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS role_bindings (
     role text PRIMARY KEY,
     agent text,
     provider_id text NOT NULL,
     model_id text NOT NULL DEFAULT '',
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS settings (
     key text PRIMARY KEY,
     value jsonb NOT NULL,
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS decisions (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
     run_id uuid REFERENCES agent_runs(run_id) ON DELETE SET NULL,
     title text NOT NULL,
     rationale text NOT NULL,
     created_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE TABLE IF NOT EXISTS qa_reports (
     id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
     project_id uuid REFERENCES projects(id) ON DELETE CASCADE,
     source text NOT NULL,
     source_run_id text,
     health_score integer NOT NULL,
     threshold integer NOT NULL DEFAULT 85,
     dimensions jsonb NOT NULL,
     findings jsonb NOT NULL DEFAULT '[]',
     summary text NOT NULL DEFAULT '',
     status text NOT NULL DEFAULT 'pending_review',
     created_at timestamptz NOT NULL DEFAULT now(),
     updated_at timestamptz NOT NULL DEFAULT now()
   )`,
  `CREATE INDEX IF NOT EXISTS idx_messages_session ON chat_messages(session_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_plans_project ON plans(project_id, created_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_runs_project ON agent_runs(project_id, started_at DESC)`,
  `CREATE INDEX IF NOT EXISTS idx_events_run_seq ON stream_events(run_id, seq)`,
  `CREATE INDEX IF NOT EXISTS idx_gates_build ON quality_gates(build_run_id)`,
  `CREATE INDEX IF NOT EXISTS idx_qa_reports_project ON qa_reports(project_id, created_at DESC)`,
];

export async function migrate(pool: pg.Pool): Promise<void> {
  for (const statement of STATEMENTS) {
    await pool.query(statement);
  }
}
