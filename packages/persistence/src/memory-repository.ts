import type {
  AgentRun,
  ChatMessage,
  ChatSession,
  ExecutionPlan,
  Project,
  QaReport,
  QualityGateResult,
  RoleBinding,
  TechnicalSpec,
} from '@epsilon/contracts';
import type { EpsilonRepository } from './repository.js';

/** Adaptador en memoria (fallback cuando Postgres no está disponible). */
export class MemoryRepository implements EpsilonRepository {
  private readonly projects = new Map<string, Project>();
  private readonly sessions = new Map<string, ChatSession>();
  private readonly messages = new Map<string, ChatMessage[]>();
  private readonly specs = new Map<string, TechnicalSpec>();
  private readonly plans = new Map<string, ExecutionPlan>();
  private readonly runs = new Map<string, AgentRun>();
  private readonly gates = new Map<string, QualityGateResult>();
  private readonly qaReports = new Map<string, QaReport>();
  private readonly roles = new Map<string, RoleBinding>();
  private readonly opencodeSessions = new Map<string, string>();

  async createProject(project: Project): Promise<Project> {
    this.projects.set(project.id, project);
    return project;
  }
  async getProject(id: string): Promise<Project | null> {
    return this.projects.get(id) ?? null;
  }
  async listProjects(): Promise<Project[]> {
    return [...this.projects.values()];
  }

  async createSession(session: ChatSession): Promise<ChatSession> {
    this.sessions.set(session.id, session);
    this.messages.set(session.id, []);
    return session;
  }
  async getSession(id: string): Promise<ChatSession | null> {
    return this.sessions.get(id) ?? null;
  }
  async listSessions(projectId?: string): Promise<ChatSession[]> {
    const all = [...this.sessions.values()];
    return projectId ? all.filter((s) => s.projectId === projectId) : all;
  }
  async saveSession(session: ChatSession): Promise<ChatSession> {
    this.sessions.set(session.id, session);
    return session;
  }

  async addMessage(message: ChatMessage): Promise<ChatMessage> {
    const list = this.messages.get(message.sessionId) ?? [];
    list.push(message);
    this.messages.set(message.sessionId, list);
    return message;
  }
  async listMessages(sessionId: string): Promise<ChatMessage[]> {
    return [...(this.messages.get(sessionId) ?? [])];
  }

  async saveSpec(spec: TechnicalSpec): Promise<TechnicalSpec> {
    this.specs.set(spec.id, spec);
    return spec;
  }
  async getSpec(id: string): Promise<TechnicalSpec | null> {
    return this.specs.get(id) ?? null;
  }
  async listSpecs(projectId?: string): Promise<TechnicalSpec[]> {
    const all = [...this.specs.values()];
    return projectId ? all.filter((s) => s.projectId === projectId) : all;
  }

  async savePlan(plan: ExecutionPlan): Promise<ExecutionPlan> {
    this.plans.set(plan.id, plan);
    return plan;
  }
  async getPlan(id: string): Promise<ExecutionPlan | null> {
    return this.plans.get(id) ?? null;
  }
  async listPlans(projectId?: string): Promise<ExecutionPlan[]> {
    const all = [...this.plans.values()];
    return projectId ? all.filter((p) => p.projectId === projectId) : all;
  }

  async saveRun(run: AgentRun): Promise<AgentRun> {
    this.runs.set(run.runId, run);
    return run;
  }
  async getRun(runId: string): Promise<AgentRun | null> {
    return this.runs.get(runId) ?? null;
  }
  async listRuns(projectId?: string): Promise<AgentRun[]> {
    const all = [...this.runs.values()];
    return projectId ? all.filter((r) => r.projectId === projectId) : all;
  }

  async saveGate(gate: QualityGateResult): Promise<QualityGateResult> {
    this.gates.set(gate.buildRunId, gate);
    return gate;
  }
  async getGate(buildRunId: string): Promise<QualityGateResult | null> {
    return this.gates.get(buildRunId) ?? null;
  }

  async saveQaReport(report: QaReport): Promise<QaReport> {
    this.qaReports.set(report.id, report);
    return report;
  }
  async getQaReport(id: string): Promise<QaReport | null> {
    return this.qaReports.get(id) ?? null;
  }
  async listQaReports(projectId?: string): Promise<QaReport[]> {
    const all = [...this.qaReports.values()];
    return projectId ? all.filter((r) => r.projectId === projectId) : all;
  }
  async updateQaReport(report: QaReport): Promise<QaReport> {
    this.qaReports.set(report.id, report);
    return report;
  }

  async listRoles(): Promise<RoleBinding[]> {
    return [...this.roles.values()];
  }
  async getRole(role: string): Promise<RoleBinding | null> {
    return this.roles.get(role) ?? null;
  }
  async setRole(binding: RoleBinding): Promise<RoleBinding> {
    this.roles.set(binding.role, binding);
    return binding;
  }

  async setOpencodeSession(epsilonSessionId: string, opencodeSessionId: string): Promise<void> {
    this.opencodeSessions.set(epsilonSessionId, opencodeSessionId);
  }
  async getOpencodeSession(epsilonSessionId: string): Promise<string | null> {
    return this.opencodeSessions.get(epsilonSessionId) ?? null;
  }
}
