import { randomUUID } from 'node:crypto';
import type {
  AgentRun,
  ChatMessage,
  ChatSession,
  ExecutionPlan,
  Project,
  QualityGateResult,
  RoleBinding,
  TechnicalSpec,
} from '@epsilon/contracts';

/**
 * Repositorio en memoria para F1. La implementación Postgres/Drizzle vive en
 * @epsilon/persistence y sustituye este store sin tocar los casos de uso.
 */
export class MemoryStore {
  readonly projects = new Map<string, Project>();
  readonly sessions = new Map<string, ChatSession>();
  readonly messages = new Map<string, ChatMessage[]>();
  readonly specs = new Map<string, TechnicalSpec>();
  readonly plans = new Map<string, ExecutionPlan>();
  readonly runs = new Map<string, AgentRun>();
  readonly gates = new Map<string, QualityGateResult>();
  readonly roles = new Map<string, RoleBinding>();
  /** Mapea sessionId de Epsilon → session id de OpenCode (para continuidad del Arquitecto). */
  readonly opencodeSessions = new Map<string, string>();

  now(): string {
    return new Date().toISOString();
  }

  createProject(name: string, rootPath: string, isGitRepo: boolean, stack: string[]): Project {
    const project: Project = {
      id: randomUUID(),
      name,
      rootPath,
      isGitRepo,
      detectedStack: stack,
      createdAt: this.now(),
      updatedAt: this.now(),
    };
    this.projects.set(project.id, project);
    return project;
  }

  createSession(projectId: string, agent: string, model?: string): ChatSession {
    const session: ChatSession = {
      id: randomUUID(),
      projectId,
      phase: 'DISCOVERY',
      agent,
      model,
      createdAt: this.now(),
      updatedAt: this.now(),
    };
    this.sessions.set(session.id, session);
    this.messages.set(session.id, []);
    return session;
  }

  addMessage(sessionId: string, role: ChatMessage['role'], content: string, specCandidate = false): ChatMessage {
    const session = this.sessions.get(sessionId);
    if (!session) throw new Error('session_not_found');
    const message: ChatMessage = {
      id: randomUUID(),
      sessionId,
      role,
      content,
      phase: session.phase,
      specCandidate,
      createdAt: this.now(),
    };
    this.messages.get(sessionId)?.push(message);
    return message;
  }

  saveSpec(spec: TechnicalSpec): TechnicalSpec {
    this.specs.set(spec.id, spec);
    return spec;
  }

  savePlan(plan: ExecutionPlan): ExecutionPlan {
    this.plans.set(plan.id, plan);
    return plan;
  }
}

export const store = new MemoryStore();
