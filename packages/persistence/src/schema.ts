import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  unique,
} from 'drizzle-orm/pg-core';

/**
 * Esquema Postgres (docs/18). Keyless: ninguna columna almacena claves de proveedor.
 */

export const projects = pgTable('projects', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  rootPath: text('root_path').notNull().unique(),
  isGitRepo: boolean('is_git_repo').notNull().default(false),
  detectedStack: jsonb('detected_stack').$type<string[]>().notNull().default([]),
  defaultBranch: text('default_branch'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chatSessions = pgTable('chat_sessions', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  phase: text('phase').notNull().default('DISCOVERY'),
  agent: text('agent').notNull(),
  model: text('model'),
  title: text('title'),
  opencodeSessionId: text('opencode_session_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const chatMessages = pgTable(
  'chat_messages',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    sessionId: uuid('session_id')
      .notNull()
      .references(() => chatSessions.id, { onDelete: 'cascade' }),
    role: text('role').notNull(),
    content: text('content').notNull(),
    phase: text('phase').notNull(),
    specCandidate: boolean('spec_candidate').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_messages_session').on(t.sessionId, t.createdAt)],
);

export const specs = pgTable('specs', {
  id: uuid('id').primaryKey().defaultRandom(),
  sessionId: uuid('session_id')
    .notNull()
    .references(() => chatSessions.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  problem: text('problem').notNull(),
  acceptance: jsonb('acceptance').$type<unknown[]>().notNull().default([]),
  dataContracts: jsonb('data_contracts').$type<unknown[]>().notNull().default([]),
  edgeCases: jsonb('edge_cases').$type<string[]>().notNull().default([]),
  outOfScope: jsonb('out_of_scope').$type<string[]>().notNull().default([]),
  openQuestions: jsonb('open_questions').$type<string[]>().notNull().default([]),
  rawMarkdown: text('raw_markdown').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const plans = pgTable('plans', {
  id: uuid('id').primaryKey().defaultRandom(),
  specId: uuid('spec_id')
    .notNull()
    .references(() => specs.id, { onDelete: 'cascade' }),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  summary: text('summary').notNull(),
  risks: jsonb('risks').$type<string[]>().notNull().default([]),
  steps: jsonb('steps').$type<unknown[]>().notNull(),
  rawMarkdown: text('raw_markdown').notNull().default(''),
  generatedBy: text('generated_by').notNull(),
  editedByUser: boolean('edited_by_user').notNull().default(false),
  approvedByUser: boolean('approved_by_user').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const agentRuns = pgTable('agent_runs', {
  runId: uuid('run_id').primaryKey().defaultRandom(),
  kind: text('kind').notNull(),
  projectId: uuid('project_id')
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  planId: uuid('plan_id').references(() => plans.id, { onDelete: 'set null' }),
  agent: text('agent').notNull(),
  model: text('model'),
  sessionId: text('session_id'),
  phase: text('phase').notNull(),
  isolation: jsonb('isolation').$type<unknown>().notNull(),
  modifiedFiles: jsonb('modified_files').$type<string[]>().notNull().default([]),
  prompt: text('prompt'),
  exitCode: integer('exit_code'),
  startedAt: timestamp('started_at', { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
});

export const streamEvents = pgTable(
  'stream_events',
  {
    id: bigserial('id', { mode: 'number' }).primaryKey(),
    runId: uuid('run_id')
      .notNull()
      .references(() => agentRuns.runId, { onDelete: 'cascade' }),
    seq: bigint('seq', { mode: 'number' })
      .notNull()
      .default(sql`nextval('stream_events_seq')`),
    type: text('type').notNull(),
    payload: jsonb('payload').$type<unknown>().notNull(),
    at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_events_run_seq').on(t.runId, t.seq),
    unique('stream_events_run_seq_unique').on(t.runId, t.seq),
  ],
);

export const qualityGates = pgTable('quality_gates', {
  id: uuid('id').primaryKey().defaultRandom(),
  buildRunId: uuid('build_run_id')
    .notNull()
    .references(() => agentRuns.runId, { onDelete: 'cascade' }),
  hadesRunId: text('hades_run_id').notNull(),
  healthScore: integer('health_score').notNull(),
  threshold: integer('threshold').notNull().default(85),
  passed: boolean('passed').notNull(),
  dimensions: jsonb('dimensions').$type<unknown>().notNull(),
  findings: jsonb('findings').$type<unknown[]>().notNull().default([]),
  attempt: integer('attempt').notNull().default(1),
  reauditRunId: text('reaudit_run_id'),
  handoffPath: text('handoff_path'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const modelCatalog = pgTable(
  'model_catalog',
  {
    providerId: text('provider_id').notNull(),
    modelId: text('model_id').notNull(),
    label: text('label'),
    tier: text('tier'),
    connected: boolean('connected').notNull().default(false),
    refreshedAt: timestamp('refreshed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.providerId, t.modelId] })],
);

export const roleBindings = pgTable('role_bindings', {
  role: text('role').primaryKey(),
  agent: text('agent'),
  providerId: text('provider_id').notNull(),
  modelId: text('model_id').notNull().default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const decisions = pgTable('decisions', {
  id: uuid('id').primaryKey().defaultRandom(),
  projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
  runId: uuid('run_id').references(() => agentRuns.runId, { onDelete: 'set null' }),
  title: text('title').notNull(),
  rationale: text('rationale').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const qaReports = pgTable(
  'qa_reports',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    projectId: uuid('project_id').references(() => projects.id, { onDelete: 'cascade' }),
    source: text('source').notNull(),
    sourceRunId: text('source_run_id'),
    healthScore: integer('health_score').notNull(),
    threshold: integer('threshold').notNull().default(85),
    dimensions: jsonb('dimensions').$type<unknown>().notNull(),
    findings: jsonb('findings').$type<unknown[]>().notNull().default([]),
    summary: text('summary').notNull().default(''),
    status: text('status').notNull().default('pending_review'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('idx_qa_reports_project').on(t.projectId, t.createdAt)],
);
