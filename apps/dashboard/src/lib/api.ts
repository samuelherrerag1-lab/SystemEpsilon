import type {
  AgentRun,
  ChatMessage,
  ChatSession,
  ExecutionPlan,
  Project,
  QualityGateResult,
  StreamEvent,
} from '@epsilon/contracts';

const BASE = '/api';

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
    throw new Error(body.message ?? body.error ?? `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export interface Meta {
  contractsVersion: string;
  keyless: boolean;
  transport: string;
  hades: { url: string; healthy: boolean };
  quality: { threshold: number; maxAttempts: number };
}

export const api = {
  meta: () => req<Meta>('/meta'),
  createProject: (name: string, rootPath: string) =>
    req<Project>('/projects', { method: 'POST', body: JSON.stringify({ name, rootPath }) }),
  createSession: (projectId: string) =>
    req<ChatSession>('/sessions', { method: 'POST', body: JSON.stringify({ projectId }) }),
  chat: (sessionId: string, message: string) =>
    req<{ userMessage: ChatMessage; architectMessage: ChatMessage; phase: string }>(`/sessions/${sessionId}/chat`, {
      method: 'POST',
      body: JSON.stringify({ message }),
    }),
  saveSpec: (sessionId: string) => req(`/sessions/${sessionId}/spec`, { method: 'POST' }),
  generatePlan: (specId: string) =>
    req<{ plan: ExecutionPlan }>('/plans', { method: 'POST', body: JSON.stringify({ specId }) }),
  approvePlan: (planId: string) => req<ExecutionPlan>(`/plans/${planId}/approve`, { method: 'POST' }),
  updatePlan: (planId: string, body: { steps: ExecutionPlan['steps'] }) =>
    req<ExecutionPlan>(`/plans/${planId}`, { method: 'PUT', body: JSON.stringify(body) }),
  createBuild: (planId: string) =>
    req<{ runId: string; streamUrl: string }>('/builds', { method: 'POST', body: JSON.stringify({ planId }) }),
  getRun: (runId: string) => req<AgentRun>(`/builds/${runId}`),
  certify: (runId: string) => req<QualityGateResult>(`/builds/${runId}/certify`, { method: 'POST', body: '{}' }),
  getGate: (runId: string) => req<QualityGateResult>(`/builds/${runId}/gate`),
};

export function buildStreamUrl(runId: string): string {
  return `${BASE}/builds/${runId}/stream`;
}
