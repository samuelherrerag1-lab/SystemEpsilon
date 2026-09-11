import type {
  AgentRun,
  ChatMessage,
  ChatSession,
  ExecutionPlan,
  Project,
  QaReport,
  QualityGateResult,
  RoleBinding,
  StreamEvent,
  TechnicalSpec,
} from '@epsilon/contracts';

/**
 * Puerto de persistencia. Dos adaptadores: memoria (fallback keyless) y Postgres/Drizzle.
 * Keyless: no se persiste ninguna credencial de proveedor.
 */
export interface EpsilonRepository {
  createProject(project: Project): Promise<Project>;
  getProject(id: string): Promise<Project | null>;
  listProjects(): Promise<Project[]>;

  createSession(session: ChatSession): Promise<ChatSession>;
  getSession(id: string): Promise<ChatSession | null>;
  listSessions(projectId?: string): Promise<ChatSession[]>;
  saveSession(session: ChatSession): Promise<ChatSession>;

  addMessage(message: ChatMessage): Promise<ChatMessage>;
  listMessages(sessionId: string): Promise<ChatMessage[]>;

  saveSpec(spec: TechnicalSpec): Promise<TechnicalSpec>;
  getSpec(id: string): Promise<TechnicalSpec | null>;
  listSpecs(projectId?: string): Promise<TechnicalSpec[]>;

  savePlan(plan: ExecutionPlan): Promise<ExecutionPlan>;
  getPlan(id: string): Promise<ExecutionPlan | null>;
  listPlans(projectId?: string): Promise<ExecutionPlan[]>;

  saveRun(run: AgentRun): Promise<AgentRun>;
  getRun(runId: string): Promise<AgentRun | null>;
  listRuns(projectId?: string): Promise<AgentRun[]>;

  saveGate(gate: QualityGateResult): Promise<QualityGateResult>;
  getGate(buildRunId: string): Promise<QualityGateResult | null>;

  saveQaReport(report: QaReport): Promise<QaReport>;
  getQaReport(id: string): Promise<QaReport | null>;
  listQaReports(projectId?: string): Promise<QaReport[]>;
  updateQaReport(report: QaReport): Promise<QaReport>;

  listRoles(): Promise<RoleBinding[]>;
  getRole(role: string): Promise<RoleBinding | null>;
  setRole(binding: RoleBinding): Promise<RoleBinding>;

  setOpencodeSession(epsilonSessionId: string, opencodeSessionId: string): Promise<void>;
  getOpencodeSession(epsilonSessionId: string): Promise<string | null>;
}

/** Append-only log de eventos con reanudación (ADR-0015). */
export interface EventLogPort {
  append(event: Omit<StreamEvent, 'seq'> & { seq?: number }): Promise<StreamEvent>;
  list(runId: string, sinceSeq?: number): Promise<StreamEvent[]>;
  subscribe(runId: string, listener: (event: StreamEvent) => void): () => void;
}
