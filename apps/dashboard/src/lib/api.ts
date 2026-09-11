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
  VaultGraph,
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
  persistence: string;
  hades: { url: string; healthy: boolean };
  quality: { threshold: number; maxAttempts: number };
}

export const api = {
  meta: () => req<Meta>('/meta'),
  createProject: (name: string, rootPath: string) =>
    req<Project>('/projects', { method: 'POST', body: JSON.stringify({ name, rootPath }) }),
  createSession: (projectId: string) =>
    req<ChatSession>('/sessions', { method: 'POST', body: JSON.stringify({ projectId }) }),
  listSessions: (projectId?: string) => req<ChatSession[]>(`/sessions${projectId ? `?projectId=${projectId}` : ''}`),
  getSession: (sessionId: string) => req<{ session: ChatSession; messages: ChatMessage[] }>(`/sessions/${sessionId}`),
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
  abortRun: (runId: string) => req<{ aborted: boolean }>(`/builds/${runId}/abort`, { method: 'POST', body: '{}' }),
  verify: (runId: string) => req<QualityGateResult>(`/builds/${runId}/verify`, { method: 'POST', body: '{}' }),
  autoheal: (runId: string) =>
    req<{ status: string; runId: string }>(`/builds/${runId}/autoheal`, { method: 'POST', body: '{}' }),
  certify: (runId: string) => req<QualityGateResult>(`/builds/${runId}/certify`, { method: 'POST', body: '{}' }),
  getGate: (runId: string) => req<QualityGateResult>(`/builds/${runId}/gate`),
  listQa: (projectId?: string) => req<QaReport[]>(`/qa/reports${projectId ? `?projectId=${projectId}` : ''}`),
  approveQa: (id: string) => req<QaReport>(`/qa/reports/${id}/approve`, { method: 'POST', body: '{}' }),
  rejectQa: (id: string) => req<QaReport>(`/qa/reports/${id}/reject`, { method: 'POST', body: '{}' }),
  executeQa: (id: string) =>
    req<{ runId: string; streamUrl: string }>(`/qa/reports/${id}/execute`, { method: 'POST', body: '{}' }),
  getRoles: () => req<RoleBinding[]>('/roles'),
  setRole: (role: string, body: { providerId: string; modelId: string; agent?: string }) =>
    req<RoleBinding>(`/roles/${role}`, { method: 'PUT', body: JSON.stringify(body) }),
  getModels: () => req<{ providers: Array<{ id: string; label: string; models: Array<{ modelId: string }> }> }>('/models'),
  getVault: (projectId?: string, includeCode?: boolean) =>
    req<VaultGraph>(`/vault/graph?${projectId ? `projectId=${projectId}&` : ''}${includeCode ? 'includeCode=true' : ''}`),
  searchVault: (q: string, projectId?: string) =>
    req<Array<{ node: VaultGraph['nodes'][number]; score: number }>>(
      `/vault/search?q=${encodeURIComponent(q)}${projectId ? `&projectId=${projectId}` : ''}`,
    ),
  vaultTimeline: (projectId?: string) =>
    req<Array<{ id: string; at: string; type: string; label: string; description: string }>>(
      `/vault/timeline${projectId ? `?projectId=${projectId}` : ''}`,
    ),
  vaultCommunities: (projectId?: string) =>
    req<Array<{ id: string; label: string; nodeIds: string[]; size: number }>>(
      `/vault/communities${projectId ? `?projectId=${projectId}` : ''}`,
    ),
  semanticVault: (q: string, projectId?: string) =>
    req<{ source: string; results: Array<{ node: VaultGraph['nodes'][number]; score: number }> }>(
      `/vault/semantic?q=${encodeURIComponent(q)}${projectId ? `&projectId=${projectId}` : ''}`,
    ),
  exportVaultUrl: (projectId?: string) => `${BASE}/vault/export${projectId ? `?projectId=${projectId}` : ''}`,
  browserQa: (runId: string, url: string) =>
    req<QualityGateResult>(`/builds/${runId}/browser-qa`, { method: 'POST', body: JSON.stringify({ url }) }),
  getTools: () =>
    req<{
      mcpEnabled: boolean;
      connectivity: { npm: boolean };
      catalog: Array<{ id: string; label: string; kind: string; keyless: boolean; purpose: string }>;
    }>('/tools'),
};

export function buildStreamUrl(runId: string): string {
  return `${BASE}/builds/${runId}/stream`;
}

export interface ChatDonePayload {
  userMessage: ChatMessage;
  architectMessage: ChatMessage;
  phase: string;
  usedFallback: boolean;
}

export interface ChatToolInfo {
  name: string;
  title?: string;
  status?: string;
}

export interface ChatTraceItem {
  type: 'reasoning' | 'tool' | 'step' | 'error';
  text?: string;
  tool?: ChatToolInfo;
}

/** Consume el SSE de POST /sessions/:id/chat (fetch + ReadableStream). */
export async function chatStream(
  sessionId: string,
  message: string,
  handlers: {
    onToken: (text: string) => void;
    onReasoning?: (text: string) => void;
    onTool?: (tool: ChatToolInfo) => void;
    onStep?: (text: string) => void;
    onTraceError?: (text: string) => void;
    onFallback?: (reason: string) => void;
    onDone: (payload: ChatDonePayload) => void;
  },
): Promise<void> {
  const res = await fetch(`${BASE}/sessions/${sessionId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
  });
  if (!res.ok || !res.body) {
    const body = (await res.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  const dispatch = (event: string, data: string): void => {
    if (event === 'token') handlers.onToken((JSON.parse(data) as { text: string }).text);
    else if (event === 'reasoning') handlers.onReasoning?.((JSON.parse(data) as { text: string }).text);
    else if (event === 'tool') handlers.onTool?.((JSON.parse(data) as { tool: ChatToolInfo }).tool);
    else if (event === 'step') handlers.onStep?.((JSON.parse(data) as { text: string }).text);
    else if (event === 'trace_error') handlers.onTraceError?.((JSON.parse(data) as { text: string }).text);
    else if (event === 'fallback') handlers.onFallback?.((JSON.parse(data) as { reason: string }).reason);
    else if (event === 'done') handlers.onDone(JSON.parse(data) as ChatDonePayload);
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let idx = buffer.indexOf('\n\n');
    while (idx >= 0) {
      const raw = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 2);
      let event = 'message';
      let data = '';
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (data.length > 0) dispatch(event, data);
      idx = buffer.indexOf('\n\n');
    }
  }
}

