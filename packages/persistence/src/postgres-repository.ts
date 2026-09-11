import { desc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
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
import * as s from './schema.js';

type Database = NodePgDatabase<typeof s>;
const iso = (d: Date | string | null): string => (d instanceof Date ? d.toISOString() : (d ?? new Date().toISOString()));
const date = (v: string): Date => new Date(v);

/** Adaptador Postgres con Drizzle (ADR-0013). Keyless. */
export class PostgresRepository implements EpsilonRepository {
  constructor(private readonly db: Database) {}

  async createProject(p: Project): Promise<Project> {
    await this.db.insert(s.projects).values({
      id: p.id,
      name: p.name,
      rootPath: p.rootPath,
      isGitRepo: p.isGitRepo,
      detectedStack: p.detectedStack,
      defaultBranch: p.defaultBranch ?? null,
      createdAt: date(p.createdAt),
      updatedAt: date(p.updatedAt),
    });
    return p;
  }
  async getProject(id: string): Promise<Project | null> {
    const [row] = await this.db.select().from(s.projects).where(eq(s.projects.id, id));
    return row ? { ...row, defaultBranch: row.defaultBranch ?? undefined, createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt) } : null;
  }
  async listProjects(): Promise<Project[]> {
    const rows = await this.db.select().from(s.projects).orderBy(desc(s.projects.createdAt));
    return rows.map((row) => ({ ...row, defaultBranch: row.defaultBranch ?? undefined, createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt) }));
  }

  async createSession(session: ChatSession): Promise<ChatSession> {
    await this.db.insert(s.chatSessions).values({
      id: session.id,
      projectId: session.projectId,
      phase: session.phase,
      agent: session.agent,
      model: session.model ?? null,
      createdAt: date(session.createdAt),
      updatedAt: date(session.updatedAt),
    });
    return session;
  }
  async getSession(id: string): Promise<ChatSession | null> {
    const [row] = await this.db.select().from(s.chatSessions).where(eq(s.chatSessions.id, id));
    return row
      ? { id: row.id, projectId: row.projectId, phase: row.phase as ChatSession['phase'], agent: row.agent, model: row.model ?? undefined, createdAt: iso(row.createdAt), updatedAt: iso(row.updatedAt) }
      : null;
  }
  async listSessions(projectId?: string): Promise<ChatSession[]> {
    const rows = projectId
      ? await this.db.select().from(s.chatSessions).where(eq(s.chatSessions.projectId, projectId))
      : await this.db.select().from(s.chatSessions);
    return rows.map((row) => ({
      id: row.id,
      projectId: row.projectId,
      phase: row.phase as ChatSession['phase'],
      agent: row.agent,
      model: row.model ?? undefined,
      createdAt: iso(row.createdAt),
      updatedAt: iso(row.updatedAt),
    }));
  }
  async saveSession(session: ChatSession): Promise<ChatSession> {
    await this.db
      .update(s.chatSessions)
      .set({ phase: session.phase, agent: session.agent, model: session.model ?? null, updatedAt: date(session.updatedAt) })
      .where(eq(s.chatSessions.id, session.id));
    return session;
  }

  async addMessage(m: ChatMessage): Promise<ChatMessage> {
    await this.db.insert(s.chatMessages).values({
      id: m.id,
      sessionId: m.sessionId,
      role: m.role,
      content: m.content,
      phase: m.phase,
      specCandidate: m.specCandidate,
      createdAt: date(m.createdAt),
    });
    return m;
  }
  async listMessages(sessionId: string): Promise<ChatMessage[]> {
    const rows = await this.db.select().from(s.chatMessages).where(eq(s.chatMessages.sessionId, sessionId)).orderBy(s.chatMessages.createdAt);
    return rows.map((row) => ({ id: row.id, sessionId: row.sessionId, role: row.role as ChatMessage['role'], content: row.content, phase: row.phase as ChatMessage['phase'], specCandidate: row.specCandidate, createdAt: iso(row.createdAt) }));
  }

  async saveSpec(spec: TechnicalSpec): Promise<TechnicalSpec> {
    const values = {
      id: spec.id,
      sessionId: spec.sessionId,
      projectId: spec.projectId,
      title: spec.title,
      problem: spec.problem,
      acceptance: spec.acceptanceCriteria,
      dataContracts: spec.dataContracts,
      edgeCases: spec.edgeCases,
      outOfScope: spec.outOfScope,
      openQuestions: spec.openQuestions,
      rawMarkdown: spec.rawMarkdown,
      createdAt: date(spec.createdAt),
    };
    await this.db
      .insert(s.specs)
      .values(values)
      .onConflictDoUpdate({
        target: s.specs.id,
        set: {
          title: spec.title,
          problem: spec.problem,
          acceptance: spec.acceptanceCriteria,
          dataContracts: spec.dataContracts,
          edgeCases: spec.edgeCases,
          outOfScope: spec.outOfScope,
          openQuestions: spec.openQuestions,
          rawMarkdown: spec.rawMarkdown,
        },
      });
    return spec;
  }
  async getSpec(id: string): Promise<TechnicalSpec | null> {
    const [row] = await this.db.select().from(s.specs).where(eq(s.specs.id, id));
    return row
      ? {
          id: row.id,
          sessionId: row.sessionId,
          projectId: row.projectId,
          title: row.title,
          problem: row.problem,
          acceptanceCriteria: row.acceptance as TechnicalSpec['acceptanceCriteria'],
          dataContracts: row.dataContracts as TechnicalSpec['dataContracts'],
          edgeCases: row.edgeCases,
          outOfScope: row.outOfScope,
          openQuestions: row.openQuestions,
          rawMarkdown: row.rawMarkdown,
          createdAt: iso(row.createdAt),
        }
      : null;
  }

  async listSpecs(projectId?: string): Promise<TechnicalSpec[]> {
    const rows = projectId
      ? await this.db.select().from(s.specs).where(eq(s.specs.projectId, projectId))
      : await this.db.select().from(s.specs);
    return rows.map((row) => ({
      id: row.id,
      sessionId: row.sessionId,
      projectId: row.projectId,
      title: row.title,
      problem: row.problem,
      acceptanceCriteria: row.acceptance as TechnicalSpec['acceptanceCriteria'],
      dataContracts: row.dataContracts as TechnicalSpec['dataContracts'],
      edgeCases: row.edgeCases,
      outOfScope: row.outOfScope,
      openQuestions: row.openQuestions,
      rawMarkdown: row.rawMarkdown,
      createdAt: iso(row.createdAt),
    }));
  }

  async savePlan(plan: ExecutionPlan): Promise<ExecutionPlan> {
    const values = {
      id: plan.id,
      specId: plan.specId,
      projectId: plan.projectId,
      summary: plan.summary,
      risks: plan.risks,
      steps: plan.steps,
      rawMarkdown: plan.rawMarkdown,
      generatedBy: plan.generatedBy,
      editedByUser: plan.editedByUser,
      approvedByUser: plan.approvedByUser,
      createdAt: date(plan.generatedAt),
      updatedAt: new Date(),
    };
    await this.db
      .insert(s.plans)
      .values(values)
      .onConflictDoUpdate({
        target: s.plans.id,
        set: {
          summary: plan.summary,
          risks: plan.risks,
          steps: plan.steps,
          rawMarkdown: plan.rawMarkdown,
          generatedBy: plan.generatedBy,
          editedByUser: plan.editedByUser,
          approvedByUser: plan.approvedByUser,
          updatedAt: new Date(),
        },
      });
    return plan;
  }
  async getPlan(id: string): Promise<ExecutionPlan | null> {
    const [row] = await this.db.select().from(s.plans).where(eq(s.plans.id, id));
    return row
      ? {
          id: row.id,
          specId: row.specId,
          projectId: row.projectId,
          summary: row.summary,
          risks: row.risks,
          steps: row.steps as ExecutionPlan['steps'],
          rawMarkdown: row.rawMarkdown,
          generatedBy: row.generatedBy,
          editedByUser: row.editedByUser,
          approvedByUser: row.approvedByUser,
          generatedAt: iso(row.createdAt),
        }
      : null;
  }

  async listPlans(projectId?: string): Promise<ExecutionPlan[]> {
    const rows = projectId
      ? await this.db.select().from(s.plans).where(eq(s.plans.projectId, projectId))
      : await this.db.select().from(s.plans);
    return rows.map((row) => ({
      id: row.id,
      specId: row.specId,
      projectId: row.projectId,
      summary: row.summary,
      risks: row.risks,
      steps: row.steps as ExecutionPlan['steps'],
      rawMarkdown: row.rawMarkdown,
      generatedBy: row.generatedBy,
      editedByUser: row.editedByUser,
      approvedByUser: row.approvedByUser,
      generatedAt: iso(row.createdAt),
    }));
  }

  async saveRun(run: AgentRun): Promise<AgentRun> {
    const values = {
      runId: run.runId,
      kind: run.kind,
      projectId: run.projectId,
      planId: run.planId ?? null,
      agent: run.agent,
      model: run.model ?? null,
      sessionId: run.sessionId ?? null,
      phase: run.phase,
      isolation: run.isolation,
      modifiedFiles: run.modifiedFiles,
      startedAt: date(run.startedAt),
      finishedAt: run.finishedAt ? date(run.finishedAt) : null,
    };
    await this.db
      .insert(s.agentRuns)
      .values(values)
      .onConflictDoUpdate({ target: s.agentRuns.runId, set: values });
    return run;
  }
  async getRun(runId: string): Promise<AgentRun | null> {
    const [row] = await this.db.select().from(s.agentRuns).where(eq(s.agentRuns.runId, runId));
    return row
      ? {
          runId: row.runId,
          kind: row.kind as AgentRun['kind'],
          projectId: row.projectId,
          planId: row.planId ?? undefined,
          agent: row.agent,
          model: row.model ?? undefined,
          sessionId: row.sessionId ?? undefined,
          phase: row.phase as AgentRun['phase'],
          isolation: row.isolation as AgentRun['isolation'],
          modifiedFiles: row.modifiedFiles,
          startedAt: iso(row.startedAt),
          finishedAt: row.finishedAt ? iso(row.finishedAt) : undefined,
        }
      : null;
  }

  async listRuns(projectId?: string): Promise<AgentRun[]> {
    const rows = projectId
      ? await this.db.select().from(s.agentRuns).where(eq(s.agentRuns.projectId, projectId))
      : await this.db.select().from(s.agentRuns);
    return rows.map((row) => ({
      runId: row.runId,
      kind: row.kind as AgentRun['kind'],
      projectId: row.projectId,
      planId: row.planId ?? undefined,
      agent: row.agent,
      model: row.model ?? undefined,
      sessionId: row.sessionId ?? undefined,
      phase: row.phase as AgentRun['phase'],
      isolation: row.isolation as AgentRun['isolation'],
      modifiedFiles: row.modifiedFiles,
      startedAt: iso(row.startedAt),
      finishedAt: row.finishedAt ? iso(row.finishedAt) : undefined,
    }));
  }

  async saveGate(gate: QualityGateResult): Promise<QualityGateResult> {
    const values = {
      id: gate.id,
      buildRunId: gate.buildRunId,
      hadesRunId: gate.hadesRunId,
      healthScore: Math.round(gate.healthScore),
      threshold: Math.round(gate.threshold),
      passed: gate.passed,
      dimensions: gate.dimensions,
      findings: gate.findings,
      attempt: gate.attempt,
      reauditRunId: gate.reauditRunId ?? null,
      handoffPath: gate.handoffPath ?? null,
      createdAt: date(gate.createdAt),
    };
    await this.db
      .insert(s.qualityGates)
      .values(values)
      .onConflictDoUpdate({ target: s.qualityGates.id, set: values });
    return gate;
  }
  async getGate(buildRunId: string): Promise<QualityGateResult | null> {
    const [row] = await this.db.select().from(s.qualityGates).where(eq(s.qualityGates.buildRunId, buildRunId)).orderBy(desc(s.qualityGates.createdAt));
    if (!row) return null;
    return {
      id: row.id,
      buildRunId: row.buildRunId,
      hadesRunId: row.hadesRunId,
      healthScore: row.healthScore,
      threshold: row.threshold,
      passed: row.passed,
      dimensions: row.dimensions as QualityGateResult['dimensions'],
      findings: row.findings as QualityGateResult['findings'],
      attempt: row.attempt,
      reauditRunId: row.reauditRunId ?? undefined,
      handoffPath: row.handoffPath ?? undefined,
      createdAt: iso(row.createdAt),
    };
  }

  async saveQaReport(report: QaReport): Promise<QaReport> {
    await this.db.insert(s.qaReports).values({
      id: report.id,
      projectId: report.projectId ?? null,
      source: report.source,
      sourceRunId: report.sourceRunId ?? null,
      healthScore: Math.round(report.healthScore),
      threshold: Math.round(report.threshold),
      dimensions: report.dimensions,
      findings: report.findings,
      summary: report.summary,
      status: report.status,
      createdAt: date(report.createdAt),
      updatedAt: date(report.updatedAt),
    });
    return report;
  }
  async getQaReport(id: string): Promise<QaReport | null> {
    const [row] = await this.db.select().from(s.qaReports).where(eq(s.qaReports.id, id));
    return row ? mapQaReport(row) : null;
  }
  async listQaReports(projectId?: string): Promise<QaReport[]> {
    const rows = projectId
      ? await this.db.select().from(s.qaReports).where(eq(s.qaReports.projectId, projectId)).orderBy(desc(s.qaReports.createdAt))
      : await this.db.select().from(s.qaReports).orderBy(desc(s.qaReports.createdAt));
    return rows.map(mapQaReport);
  }
  async updateQaReport(report: QaReport): Promise<QaReport> {
    await this.db
      .update(s.qaReports)
      .set({ status: report.status, updatedAt: date(report.updatedAt) })
      .where(eq(s.qaReports.id, report.id));
    return report;
  }

  async listRoles(): Promise<RoleBinding[]> {
    const rows = await this.db.select().from(s.roleBindings);
    return rows.map((row) => ({ role: row.role as RoleBinding['role'], providerId: row.providerId, modelId: row.modelId, agent: row.agent ?? undefined }));
  }
  async getRole(role: string): Promise<RoleBinding | null> {
    const [row] = await this.db.select().from(s.roleBindings).where(eq(s.roleBindings.role, role));
    return row ? { role: row.role as RoleBinding['role'], providerId: row.providerId, modelId: row.modelId, agent: row.agent ?? undefined } : null;
  }
  async setRole(binding: RoleBinding): Promise<RoleBinding> {
    const values = { role: binding.role, providerId: binding.providerId, modelId: binding.modelId, agent: binding.agent ?? null, updatedAt: new Date() };
    await this.db.insert(s.roleBindings).values(values).onConflictDoUpdate({ target: s.roleBindings.role, set: values });
    return binding;
  }

  async setOpencodeSession(epsilonSessionId: string, opencodeSessionId: string): Promise<void> {
    await this.db.update(s.chatSessions).set({ opencodeSessionId }).where(eq(s.chatSessions.id, epsilonSessionId));
  }
  async getOpencodeSession(epsilonSessionId: string): Promise<string | null> {
    const [row] = await this.db.select({ id: s.chatSessions.opencodeSessionId }).from(s.chatSessions).where(eq(s.chatSessions.id, epsilonSessionId));
    return row?.id ?? null;
  }
}

function mapQaReport(row: typeof s.qaReports.$inferSelect): QaReport {
  return {
    id: row.id,
    projectId: row.projectId ?? undefined,
    source: row.source as QaReport['source'],
    sourceRunId: row.sourceRunId ?? undefined,
    healthScore: row.healthScore,
    threshold: row.threshold,
    dimensions: row.dimensions as QaReport['dimensions'],
    findings: row.findings as QaReport['findings'],
    summary: row.summary,
    status: row.status as QaReport['status'],
    createdAt: iso(row.createdAt),
    updatedAt: iso(row.updatedAt),
  };
}
