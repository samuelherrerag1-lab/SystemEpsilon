import { z } from 'zod';

/**
 * SystemEpsilon — Contratos únicos (Ley 4: contratos primero).
 * Estos esquemas son la única verdad compartida entre API, dominio y UI.
 * LEY 1 (keyless): aquí NO se define ningún campo de API key de proveedor.
 */

export const CONTRACTS_VERSION = '0.1.0';

// ── Base ─────────────────────────────────────────────────────────────

export const ApiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  issues: z.array(z.unknown()).optional(),
  traceId: z.string().optional(),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

// ── Proyecto ─────────────────────────────────────────────────────────

export const ProjectSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  rootPath: z.string().min(1),
  isGitRepo: z.boolean().default(false),
  detectedStack: z.array(z.string()).default([]),
  defaultBranch: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type Project = z.infer<typeof ProjectSchema>;

export const CreateProjectRequestSchema = z.object({
  name: z.string().min(1),
  rootPath: z.string().min(1),
});
export type CreateProjectRequest = z.infer<typeof CreateProjectRequestSchema>;

// ── Capa 1: Entrevista / Spec ────────────────────────────────────────

export const ArchitectPhaseSchema = z.enum(['DISCOVERY', 'SPEC_READY', 'EXECUTION']);
export type ArchitectPhase = z.infer<typeof ArchitectPhaseSchema>;

export const ChatRoleSchema = z.enum(['user', 'architect', 'system']);
export type ChatRole = z.infer<typeof ChatRoleSchema>;

export const ChatSessionSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid(),
  phase: ArchitectPhaseSchema,
  agent: z.string(),
  model: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ChatSession = z.infer<typeof ChatSessionSchema>;

export const CreateSessionRequestSchema = z.object({
  projectId: z.string().uuid(),
  agent: z.string().optional(),
  model: z.string().optional(),
});
export type CreateSessionRequest = z.infer<typeof CreateSessionRequestSchema>;

export const ChatMessageSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  role: ChatRoleSchema,
  content: z.string(),
  phase: ArchitectPhaseSchema,
  specCandidate: z.boolean().default(false),
  createdAt: z.string(),
});
export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatRequestSchema = z.object({
  message: z.string().min(1),
});
export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const AcceptanceCriterionSchema = z.object({
  id: z.string(),
  statement: z.string().min(1),
  verifiableBy: z.enum(['test', 'manual', 'hades', 'build']),
});
export type AcceptanceCriterion = z.infer<typeof AcceptanceCriterionSchema>;

export const TechnicalSpecSchema = z.object({
  id: z.string().uuid(),
  sessionId: z.string().uuid(),
  projectId: z.string().uuid(),
  title: z.string().min(1),
  problem: z.string().min(1),
  acceptanceCriteria: z.array(AcceptanceCriterionSchema).min(1),
  dataContracts: z.array(z.object({ name: z.string(), schema: z.string() })).default([]),
  edgeCases: z.array(z.string()).default([]),
  outOfScope: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
  rawMarkdown: z.string(),
  createdAt: z.string(),
});
export type TechnicalSpec = z.infer<typeof TechnicalSpecSchema>;

export const SaveSpecRequestSchema = z.object({
  title: z.string().min(1),
  problem: z.string().min(1),
  acceptanceCriteria: z.array(AcceptanceCriterionSchema).min(1),
  dataContracts: z.array(z.object({ name: z.string(), schema: z.string() })).default([]),
  edgeCases: z.array(z.string()).default([]),
  outOfScope: z.array(z.string()).default([]),
  openQuestions: z.array(z.string()).default([]),
  rawMarkdown: z.string(),
});
export type SaveSpecRequest = z.infer<typeof SaveSpecRequestSchema>;

// ── Capa 2a: Plan ────────────────────────────────────────────────────

export const PlanStepSchema = z.object({
  id: z.string(),
  title: z.string().min(1),
  description: z.string(),
  filesToTouch: z.array(z.string()).default([]),
  dependsOn: z.array(z.string()).default([]),
  done: z.boolean().default(false),
});
export type PlanStep = z.infer<typeof PlanStepSchema>;

export const ExecutionPlanSchema = z.object({
  id: z.string().uuid(),
  specId: z.string().uuid(),
  projectId: z.string().uuid(),
  summary: z.string().min(1),
  risks: z.array(z.string()).default([]),
  steps: z.array(PlanStepSchema).min(1),
  rawMarkdown: z.string().default(''),
  generatedBy: z.string(),
  editedByUser: z.boolean().default(false),
  approvedByUser: z.boolean().default(false),
  generatedAt: z.string(),
});
export type ExecutionPlan = z.infer<typeof ExecutionPlanSchema>;

export const GeneratePlanRequestSchema = z.object({
  specId: z.string().uuid(),
  model: z.string().optional(),
});
export type GeneratePlanRequest = z.infer<typeof GeneratePlanRequestSchema>;

export const UpdatePlanRequestSchema = z.object({
  summary: z.string().min(1).optional(),
  risks: z.array(z.string()).optional(),
  steps: z.array(PlanStepSchema).min(1).optional(),
});
export type UpdatePlanRequest = z.infer<typeof UpdatePlanRequestSchema>;

// ── Capa 2b: Stream ──────────────────────────────────────────────────

export const StreamEventTypeSchema = z.enum([
  'phase',
  'reasoning',
  'text',
  'tool',
  'file_edit',
  'step_start',
  'step_finish',
  'permission',
  'error',
  'done',
]);
export type StreamEventType = z.infer<typeof StreamEventTypeSchema>;

export const StreamEventSchema = z.object({
  runId: z.string(),
  seq: z.number().int().nonnegative(),
  type: StreamEventTypeSchema,
  at: z.string(),
  text: z.string().optional(),
  tool: z
    .object({
      name: z.string(),
      title: z.string().optional(),
      status: z.string().optional(),
      input: z.unknown().optional(),
    })
    .optional(),
  file: z
    .object({
      path: z.string(),
      diff: z.string().optional(),
      added: z.number().optional(),
      removed: z.number().optional(),
    })
    .optional(),
  permission: z
    .object({
      permissionId: z.string(),
      title: z.string().optional(),
    })
    .optional(),
  raw: z.unknown().optional(),
});
export type StreamEvent = z.infer<typeof StreamEventSchema>;

// ── Ejecución ────────────────────────────────────────────────────────

export const AgentRunKindSchema = z.enum(['plan', 'build', 'heal']);
export type AgentRunKind = z.infer<typeof AgentRunKindSchema>;

export const AgentRunPhaseSchema = z.enum(['queued', 'isolating', 'running', 'completed', 'failed']);
export type AgentRunPhase = z.infer<typeof AgentRunPhaseSchema>;

export const IsolationInfoSchema = z.object({
  strategy: z.enum(['git-worktree', 'snapshot', 'git-worktree+snapshot']),
  ref: z.string().optional(),
  worktreePath: z.string().optional(),
  snapshotPath: z.string().optional(),
  baseCommit: z.string().optional(),
});
export type IsolationInfo = z.infer<typeof IsolationInfoSchema>;

export const AgentRunSchema = z.object({
  runId: z.string().uuid(),
  kind: AgentRunKindSchema,
  projectId: z.string().uuid(),
  planId: z.string().uuid().optional(),
  agent: z.string(),
  model: z.string().optional(),
  sessionId: z.string().optional(),
  phase: AgentRunPhaseSchema,
  isolation: IsolationInfoSchema,
  modifiedFiles: z.array(z.string()).default([]),
  startedAt: z.string(),
  finishedAt: z.string().optional(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

export const ExecuteBuildRequestSchema = z.object({
  planId: z.string().uuid(),
  model: z.string().optional(),
});
export type ExecuteBuildRequest = z.infer<typeof ExecuteBuildRequestSchema>;

export const VerifyRequestSchema = z.object({
  threshold: z.number().min(0).max(100).optional(),
  autoCorrect: z.boolean().optional(),
  maxAttempts: z.number().int().positive().max(10).optional(),
});
export type VerifyRequest = z.infer<typeof VerifyRequestSchema>;

// ── Capa 3: Compuerta ────────────────────────────────────────────────

export const QualityGateResultSchema = z.object({
  id: z.string().uuid(),
  buildRunId: z.string().uuid(),
  hadesRunId: z.string(),
  healthScore: z.number().min(0).max(100),
  threshold: z.number().min(0).max(100).default(85),
  passed: z.boolean(),
  dimensions: z.object({
    architecture: z.number(),
    visual: z.number(),
    feedback: z.number(),
    accessibility: z.number(),
  }),
  findings: z.array(
    z.object({
      id: z.string(),
      severity: z.string(),
      title: z.string(),
      surface: z.string(),
    }),
  ),
  attempt: z.number().int().positive().default(1),
  reauditRunId: z.string().optional(),
  handoffPath: z.string().optional(),
  createdAt: z.string(),
});
export type QualityGateResult = z.infer<typeof QualityGateResultSchema>;

export const CertifyRequestSchema = z.object({
  missionId: z.string().optional(),
  threshold: z.number().min(0).max(100).optional(),
});
export type CertifyRequest = z.infer<typeof CertifyRequestSchema>;

export const BrowserQaRequestSchema = z.object({
  url: z.string().url(),
  threshold: z.number().min(0).max(100).optional(),
});
export type BrowserQaRequest = z.infer<typeof BrowserQaRequestSchema>;

// ── Proveedores y roles (hot-swap, keyless) ──────────────────────────

export const AgentRoleSchema = z.enum(['architect', 'planner', 'builder', 'verifier', 'documenter']);
export type AgentRole = z.infer<typeof AgentRoleSchema>;

export const ProviderConfigSchema = z.object({
  id: z.string(),
  label: z.string(),
  models: z.array(z.string()).default([]),
  rateLimitRpm: z.number().optional(),
  tier: z.enum(['free', 'paid', 'local']),
  enabled: z.boolean().default(true),
});
export type ProviderConfig = z.infer<typeof ProviderConfigSchema>;

export const RoleBindingSchema = z.object({
  role: AgentRoleSchema,
  providerId: z.string(),
  modelId: z.string().default(''),
  agent: z.string().optional(),
});
export type RoleBinding = z.infer<typeof RoleBindingSchema>;

export const SetRoleRequestSchema = z.object({
  providerId: z.string().min(1),
  modelId: z.string().default(''),
  agent: z.string().optional(),
});
export type SetRoleRequest = z.infer<typeof SetRoleRequestSchema>;

// ── QA entrante (revisión en Epsilon) ────────────────────────────────
// Hades deja de orquestar: produce QA y lo envía a Epsilon para revisión.
// Epsilon es quien aprueba y ejecuta la construcción (ADR-0018).

export const QaSourceSchema = z.enum(['hades', 'internal']);
export type QaSource = z.infer<typeof QaSourceSchema>;

export const QaReportStatusSchema = z.enum(['pending_review', 'approved', 'rejected', 'executed']);
export type QaReportStatus = z.infer<typeof QaReportStatusSchema>;

export const QaFindingSchema = z.object({
  id: z.string(),
  severity: z.string(),
  title: z.string(),
  surface: z.string().default(''),
  detail: z.string().optional(),
});
export type QaFinding = z.infer<typeof QaFindingSchema>;

export const QaDimensionsSchema = z.object({
  architecture: z.number(),
  visual: z.number(),
  feedback: z.number(),
  accessibility: z.number(),
});

export const QaReportSchema = z.object({
  id: z.string().uuid(),
  projectId: z.string().uuid().optional(),
  source: QaSourceSchema,
  sourceRunId: z.string().optional(),
  healthScore: z.number().min(0).max(100),
  threshold: z.number().min(0).max(100).default(85),
  dimensions: QaDimensionsSchema,
  findings: z.array(QaFindingSchema),
  summary: z.string().default(''),
  status: QaReportStatusSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type QaReport = z.infer<typeof QaReportSchema>;

export const QaIntakeRequestSchema = z.object({
  projectId: z.string().uuid().optional(),
  projectRootPath: z.string().optional(),
  source: QaSourceSchema.default('hades'),
  sourceRunId: z.string().optional(),
  healthScore: z.number().min(0).max(100),
  threshold: z.number().min(0).max(100).optional(),
  dimensions: QaDimensionsSchema.optional(),
  findings: z.array(QaFindingSchema).default([]),
  summary: z.string().default(''),
});
export type QaIntakeRequest = z.infer<typeof QaIntakeRequestSchema>;

// ── Vault / Graphiti (grafo de conocimiento) ─────────────────────────

export const VaultNodeTypeSchema = z.enum([
  'project',
  'session',
  'spec',
  'plan',
  'step',
  'run',
  'gate',
  'qa',
  'file',
  'decision',
  'episode',
  'code',
]);
export type VaultNodeType = z.infer<typeof VaultNodeTypeSchema>;

export const VaultNodeSchema = z.object({
  id: z.string(),
  type: VaultNodeTypeSchema,
  label: z.string(),
  subtitle: z.string().default(''),
  tags: z.array(z.string()).default([]),
  at: z.string().optional(),
  meta: z.record(z.string(), z.unknown()).default({}),
});
export type VaultNode = z.infer<typeof VaultNodeSchema>;

export const VaultEdgeSchema = z.object({
  id: z.string(),
  from: z.string(),
  to: z.string(),
  label: z.string().default(''),
  at: z.string().optional(),
});
export type VaultEdge = z.infer<typeof VaultEdgeSchema>;

export const VaultGraphSchema = z.object({
  nodes: z.array(VaultNodeSchema),
  edges: z.array(VaultEdgeSchema),
  generatedAt: z.string(),
});
export type VaultGraph = z.infer<typeof VaultGraphSchema>;

export const VaultSearchResultSchema = z.object({
  node: VaultNodeSchema,
  score: z.number(),
});
export type VaultSearchResult = z.infer<typeof VaultSearchResultSchema>;

export const VaultTimelineEntrySchema = z.object({
  id: z.string(),
  at: z.string(),
  type: VaultNodeTypeSchema,
  label: z.string(),
  description: z.string().default(''),
});
export type VaultTimelineEntry = z.infer<typeof VaultTimelineEntrySchema>;

export const VaultCommunitySchema = z.object({
  id: z.string(),
  label: z.string(),
  nodeIds: z.array(z.string()),
  size: z.number(),
});
export type VaultCommunity = z.infer<typeof VaultCommunitySchema>;
