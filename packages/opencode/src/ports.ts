import type { StreamEvent } from '@epsilon/contracts';

/**
 * Puertos segregados (ISP) — ADR-0016.
 * Cada consumidor depende solo de la capacidad que usa.
 */

export interface ModelRef {
  providerId: string;
  modelId: string;
}

export interface ModelInfo {
  providerId: string;
  modelId: string;
  label?: string;
  tier?: 'free' | 'paid' | 'local';
  connected?: boolean;
}

export interface ProviderInfo {
  id: string;
  label: string;
  connected: boolean;
  models: ModelInfo[];
}

export interface ProviderCatalog {
  providers: ProviderInfo[];
  defaults: Record<string, string>;
}

export interface AgentInfo {
  name: string;
  mode?: string;
  description?: string;
}

export interface PlanDraftStep {
  title: string;
  description: string;
  filesToTouch: string[];
  dependsOn: string[];
}

export interface PlanDraft {
  summary: string;
  risks: string[];
  steps: PlanDraftStep[];
  rawMarkdown: string;
}

export interface PlanInput {
  specPrompt: string;
  projectPath: string;
  agent?: string;
  model?: ModelRef;
}

export interface PlanResult {
  draft: PlanDraft;
  raw: string;
  sessionId?: string;
}

export interface BuildInput {
  planPrompt: string;
  workdir: string;
  agent?: string;
  model?: ModelRef;
  runId: string;
}

export interface BuildResult {
  sessionId?: string;
  modifiedFiles: string[];
  exitCode: number;
}

export type EventSink = (event: StreamEvent) => void;

export interface ModelCatalogPort {
  listModels(): Promise<ProviderCatalog>;
  listAgents(): Promise<AgentInfo[]>;
}

export interface PlanningAgentPort {
  generatePlan(input: PlanInput): Promise<PlanResult>;
}

export interface ExecutionAgentPort {
  executeBuild(input: BuildInput, sink: EventSink): Promise<BuildResult>;
  abort(sessionId: string): Promise<void>;
}

// ── Capa 1: Arquitecto (keyless; el modelo lo provee OpenCode) ─────────

export interface ArchitectHistoryItem {
  role: 'user' | 'architect';
  content: string;
}

export interface ArchitectTurnInput {
  projectPath: string;
  message: string;
  agent?: string;
  model?: ModelRef;
  history?: ArchitectHistoryItem[];
  opencodeSessionId?: string;
}

export type ArchitectChunkType = 'text' | 'reasoning' | 'tool' | 'step' | 'error';

export interface ArchitectChunk {
  type: ArchitectChunkType;
  text?: string;
  tool?: { name: string; title?: string; status?: string };
  opencodeSessionId?: string;
}

export interface ArchitectLlmPort {
  /** Streaming de un turno del Arquitecto: texto, razonamiento, tools y pasos. */
  chatArchitectStream(input: ArchitectTurnInput): AsyncIterable<ArchitectChunk>;
}
