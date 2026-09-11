import { randomUUID } from 'node:crypto';
import type { StreamEvent } from '@epsilon/contracts';
import type {
  AgentInfo,
  ArchitectChunk,
  ArchitectLlmPort,
  ArchitectTurnInput,
  BuildInput,
  BuildResult,
  EventSink,
  ExecutionAgentPort,
  ModelCatalogPort,
  ModelRef,
  PlanInput,
  PlanResult,
  PlanningAgentPort,
  ProviderCatalog,
} from './ports.js';
import { parsePlan } from './plan-parser.js';
import { normalizeEvent } from './event-normalizer.js';
import { buildArchitectPrompt } from './architect-prompt.js';

const PLAN_JSON_SCHEMA = {
  type: 'object',
  properties: {
    summary: { type: 'string' },
    risks: { type: 'array', items: { type: 'string' } },
    steps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          description: { type: 'string' },
          filesToTouch: { type: 'array', items: { type: 'string' } },
          dependsOn: { type: 'array', items: { type: 'string' } },
        },
        required: ['title', 'description', 'filesToTouch'],
      },
    },
  },
  required: ['summary', 'steps'],
} as const;

interface OpencodePart {
  type?: string;
  text?: string;
  tool?: string;
  state?: { title?: string; status?: string; input?: unknown };
}

interface MessageResponse {
  info?: { id?: string; error?: { name?: string; message?: string } };
  parts?: OpencodePart[];
}

/**
 * Adaptador primario: servidor headless de OpenCode (OpenAPI 3.1). ADR-0008.
 * Keyless: no gestiona credenciales; el servidor autentica los proveedores.
 */
export class OpencodeServerAdapter
  implements ModelCatalogPort, PlanningAgentPort, ExecutionAgentPort, ArchitectLlmPort
{
  constructor(
    private readonly baseUrl: string,
    private readonly password?: string,
  ) {}

  private headers(): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.password) {
      headers.Authorization = `Basic ${Buffer.from(`opencode:${this.password}`).toString('base64')}`;
    }
    return headers;
  }

  private async req<T>(path: string, init?: RequestInit): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers: { ...this.headers(), ...(init?.headers ?? {}) },
    });
    if (!res.ok) {
      throw new Error(`OpenCode ${path} → ${res.status} ${res.statusText}`);
    }
    return (await res.json()) as T;
  }

  async health(): Promise<{ healthy: boolean; version?: string }> {
    return this.req<{ healthy: boolean; version?: string }>('/global/health');
  }

  async listModels(): Promise<ProviderCatalog> {
    const [config, providers] = await Promise.all([
      this.req<{ providers?: Array<{ id: string; name?: string; models?: Record<string, unknown> }>; default?: Record<string, string> }>(
        '/config/providers',
      ),
      this.req<{ connected?: string[] }>('/provider').catch(() => ({ connected: [] as string[] })),
    ]);
    const connected = new Set(providers.connected ?? []);
    return {
      providers: (config.providers ?? []).map((p) => ({
        id: p.id,
        label: p.name ?? p.id,
        connected: connected.has(p.id),
        models: Object.keys(p.models ?? {}).map((modelId) => ({
          providerId: p.id,
          modelId,
          tier: 'free' as const,
        })),
      })),
      defaults: config.default ?? {},
    };
  }

  async listAgents(): Promise<AgentInfo[]> {
    const agents = await this.req<Array<{ name: string; mode?: string; description?: string }>>('/agent');
    return agents.map((a) => ({ name: a.name, mode: a.mode, description: a.description }));
  }

  private async createSession(projectPath: string, title: string): Promise<string> {
    const session = await this.req<{ id: string }>('/session', {
      method: 'POST',
      body: JSON.stringify({ title, directory: projectPath }),
    });
    return session.id;
  }

  async generatePlan(input: PlanInput): Promise<PlanResult> {
    const sessionId = await this.createSession(input.projectPath, 'epsilon:plan');
    const body = {
      agent: input.agent ?? 'epsilon-planner',
      model: input.model ? toSdkModel(input.model) : undefined,
      parts: [{ type: 'text', text: input.specPrompt }],
      format: { type: 'json_schema', schema: PLAN_JSON_SCHEMA, retryCount: 2 },
    };
    const res = await this.req<MessageResponse>(`/session/${sessionId}/message`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    const raw = collectText(res.parts);
    const structured = (res.info as { structured_output?: unknown } | undefined)?.structured_output;
    const draft = structured
      ? parsePlan(JSON.stringify({ ...(structured as object), rawMarkdown: raw }))
      : parsePlan(raw);
    draft.rawMarkdown = raw;
    return { draft, raw, sessionId };
  }

  async executeBuild(input: BuildInput, sink: EventSink): Promise<BuildResult> {
    const sessionId = await this.createSession(input.workdir, `epsilon:build:${input.runId}`);
    const body = {
      agent: input.agent ?? 'epsilon-builder',
      model: input.model ? toSdkModel(input.model) : undefined,
      parts: [{ type: 'text', text: input.planPrompt }],
    };
    const res = await this.req<MessageResponse>(`/session/${sessionId}/message`, {
      method: 'POST',
      body: JSON.stringify(body),
    });

    let seq = 0;
    for (const part of res.parts ?? []) {
      const normalized = normalizeEvent(
        { type: part.type, part },
        input.runId,
        seq,
      );
      if (normalized) {
        sink(normalized);
        seq += 1;
      }
    }

    const diff = await this.req<Array<{ path?: string }>>(`/session/${sessionId}/diff`).catch(() => []);
    const modifiedFiles = diff.map((d) => d.path ?? '').filter(Boolean);
    sink({ runId: input.runId, seq, type: 'done', at: new Date().toISOString() });
    return { sessionId, modifiedFiles, exitCode: 0 };
  }

  async abort(sessionId: string): Promise<void> {
    await this.req(`/session/${sessionId}/abort`, { method: 'POST' }).catch(() => undefined);
  }

  /**
   * Turno del Arquitecto. La sesión de OpenCode conserva el historial; se reutiliza
   * `opencodeSessionId` entre turnos. La respuesta se entrega como un chunk.
   * (El streaming token-a-token real vía `GET /event` se integra en F0/F2.)
   */
  async *chatArchitectStream(input: ArchitectTurnInput): AsyncIterable<ArchitectChunk> {
    let sessionId = input.opencodeSessionId;
    if (!sessionId) {
      sessionId = await this.createSession(input.projectPath, 'epsilon:architect');
    }
    const body = {
      agent: input.agent ?? 'epsilon-architect',
      model: input.model ? toSdkModel(input.model) : undefined,
      parts: [{ type: 'text', text: buildArchitectPrompt(input, false) }],
    };
    const res = await this.req<MessageResponse>(`/session/${sessionId}/message`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
    for (const part of res.parts ?? []) {
      if (part.type === 'text' && typeof part.text === 'string') {
        yield { type: 'text', text: part.text, opencodeSessionId: sessionId };
      }
    }
    yield { type: 'text', text: '', opencodeSessionId: sessionId };
  }
}

function toSdkModel(model: ModelRef): { providerID: string; modelID: string } {
  return { providerID: model.providerId, modelID: model.modelId };
}

function collectText(parts: OpencodePart[] | undefined): string {
  if (!parts) return '';
  return parts
    .filter((p) => p.type === 'text' && typeof p.text === 'string')
    .map((p) => p.text)
    .join('\n')
    .trim();
}

export function newRunId(): string {
  return randomUUID();
}

export type { StreamEvent };
