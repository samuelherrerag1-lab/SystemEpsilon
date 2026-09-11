import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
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

/** Resuelve el binario real de OpenCode. Prefiere el .exe para pasar args sin shell. */
function resolveOpencodeExe(explicit?: string): { bin: string; shell: boolean } {
  const candidates = [
    explicit && explicit !== 'opencode' ? explicit : '',
    process.env.OPENCODE_BIN && process.env.OPENCODE_BIN !== 'opencode' ? process.env.OPENCODE_BIN : '',
    path.join(process.env.APPDATA ?? '', 'npm', 'node_modules', 'opencode-ai', 'bin', 'opencode.exe'),
    path.join(process.env.LOCALAPPDATA ?? '', 'npm', 'node_modules', 'opencode-ai', 'bin', 'opencode.exe'),
  ].filter((c) => c.length > 0);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return { bin: candidate, shell: false };
  }
  return { bin: explicit ?? 'opencode', shell: true };
}

function extractText(line: string): string {
  if (line.length === 0) return '';
  try {
    const evt = JSON.parse(line) as { type?: string; part?: { type?: string; text?: string } };
    if (evt.type === 'text' && typeof evt.part?.text === 'string') return evt.part.text;
    return '';
  } catch {
    return line.startsWith('{') ? '' : line;
  }
}

export interface CliOptions {
  bin?: string;
  cwdFallback?: string;
  /** Directorio de config de OpenCode que expone los agentes epsilon-* en el proyecto objetivo. */
  configDir?: string;
  /** Config adicional (OpenCode `OPENCODE_CONFIG`) para MCP/plugins. Opcional. */
  runtimeConfig?: string;
}

interface RunResult {
  code: number;
  stdout: string[];
  stderr: string[];
}

/**
 * Adaptador de respaldo: CLI de OpenCode por corrida. ADR-0008.
 * Keyless: no usa claves; el CLI autentica los proveedores.
 */
export class OpencodeCliAdapter
  implements ModelCatalogPort, PlanningAgentPort, ExecutionAgentPort, ArchitectLlmPort
{
  private readonly exe: { bin: string; shell: boolean };

  constructor(private readonly options: CliOptions = {}) {
    this.exe = resolveOpencodeExe(options.bin);
  }

  private get bin(): string {
    return this.exe.bin;
  }

  private spawnEnv(useMcp = false): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env, OPENCODE: '1' };
    if (this.options.configDir) env.OPENCODE_CONFIG_DIR = this.options.configDir;
    if (useMcp && this.options.runtimeConfig) env.OPENCODE_CONFIG = this.options.runtimeConfig;
    return env;
  }

  /** `--auto` solo si el usuario lo habilita explícitamente (OPENCODE_AUTO=true). */
  private autoArgs(): string[] {
    return process.env.OPENCODE_AUTO === 'true' ? ['--auto'] : [];
  }

  private run(args: string[], cwd: string, onLine?: (line: string) => void, useMcp = false): Promise<RunResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.bin, args, {
        cwd,
        shell: this.exe.shell,
        windowsHide: true,
        env: this.spawnEnv(useMcp),
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      const stdout: string[] = [];
      const stderr: string[] = [];
      let buffer = '';
      child.stdout?.on('data', (chunk: Buffer) => {
        buffer += chunk.toString('utf8');
        let idx = buffer.indexOf('\n');
        while (idx >= 0) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if (line.length > 0) {
            stdout.push(line);
            onLine?.(line);
          }
          idx = buffer.indexOf('\n');
        }
      });
      child.stderr?.on('data', (chunk: Buffer) => stderr.push(chunk.toString('utf8').trim()));
      child.on('error', reject);
      child.on('close', (code) => {
        if (buffer.trim().length > 0) {
          stdout.push(buffer.trim());
          onLine?.(buffer.trim());
        }
        resolve({ code: code ?? 0, stdout, stderr });
      });
    });
  }

  async listModels(): Promise<ProviderCatalog> {
    const { stdout } = await this.run(['models'], process.cwd()).catch(() => ({ stdout: [] as string[], code: 1, stderr: [] }));
    const models: ProviderCatalog['providers'][number]['models'] = [];
    for (const line of stdout) {
      const match = line.match(/^([\w.-]+)\/([\w.:-]+)$/);
      if (match) {
        models.push({ providerId: match[1]!, modelId: match[2]!, tier: 'free' });
      }
    }
    return { providers: [{ id: 'opencode', label: 'OpenCode', connected: true, models }], defaults: {} };
  }

  async listAgents(): Promise<AgentInfo[]> {
    const { stdout } = await this.run(['agent', 'list'], process.cwd()).catch(() => ({ stdout: [] as string[], code: 1, stderr: [] }));
    return stdout
      .map((line) => line.match(/^([\w-]+)\s*\((primary|subagent|all)\)/))
      .filter((m): m is RegExpMatchArray => m !== null)
      .map((m) => ({ name: m[1]!, mode: m[2] }));
  }

  async generatePlan(input: PlanInput): Promise<PlanResult> {
    const args = ['run', '--agent', input.agent ?? 'epsilon-planner', '--format', 'json', ...this.autoArgs(), '--dir', input.projectPath];
    if (input.model) args.push('--model', `${input.model.providerId}/${input.model.modelId}`);
    args.push(input.specPrompt);

    const texts: string[] = [];
    const { code } = await this.run(args, input.projectPath, (line) => {
      try {
        const evt = JSON.parse(line) as { type?: string; part?: { type?: string; text?: string } };
        if (evt.type === 'text' && typeof evt.part?.text === 'string') texts.push(evt.part.text);
      } catch {
        texts.push(line);
      }
    }, true);
    if (code !== 0) throw new Error(`OpenCode plan terminó con código ${code}`);
    const raw = texts.join('\n').trim();
    const draft = parsePlan(raw);
    return { draft, raw };
  }

  async executeBuild(input: BuildInput, sink: EventSink): Promise<BuildResult> {
    const args = ['run', '--agent', input.agent ?? 'epsilon-builder', '--format', 'json', ...this.autoArgs(), '--dir', input.workdir];
    if (input.model) args.push('--model', `${input.model.providerId}/${input.model.modelId}`);
    args.push(input.planPrompt);

    let seq = 0;
    const modified = new Set<string>();
    const { code } = await this.run(args, input.workdir, (line) => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        parsed = { type: 'text', part: { type: 'text', text: line } };
      }
      const normalized = normalizeEvent(parsed, input.runId, seq);
      if (normalized) {
        if (normalized.type === 'file_edit' && normalized.file?.path) modified.add(normalized.file.path);
        sink(normalized);
        seq += 1;
      }
    }, true);
    sink({ runId: input.runId, seq, type: 'done', at: new Date().toISOString() } as StreamEvent);
    return { modifiedFiles: [...modified], exitCode: code };
  }

  async abort(): Promise<void> {
    // El CLI por corrida no expone abort remoto; se gestiona matando el PID rastreado.
    return Promise.resolve();
  }

  /** Turno del Arquitecto por CLI con streaming real (JSON por línea). */
  async *chatArchitectStream(input: ArchitectTurnInput): AsyncIterable<ArchitectChunk> {
    const prompt = buildArchitectPrompt(input, !input.opencodeSessionId);
    const args = ['run', '--agent', input.agent ?? 'epsilon-architect', '--format', 'json', ...this.autoArgs(), '--dir', input.projectPath];
    if (input.opencodeSessionId) args.push('--session', input.opencodeSessionId);
    if (input.model) args.push('--model', `${input.model.providerId}/${input.model.modelId}`);
    args.push(prompt);

    const child = spawn(this.bin, args, {
      cwd: input.projectPath,
      shell: this.exe.shell,
      windowsHide: true,
      env: this.spawnEnv(),
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const queue: ArchitectChunk[] = [];
    let wake: (() => void) | null = null;
    let done = false;
    let code = 0;
    let buffer = '';
    let capturedSession: string | undefined;
    let seq = 0;

    const emit = (chunk: ArchitectChunk): void => {
      queue.push(chunk);
      wake?.();
      wake = null;
    };

    const handleLine = (line: string): void => {
      if (line.length === 0) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        if (!line.startsWith('{')) emit({ type: 'text', text: line, opencodeSessionId: capturedSession });
        return;
      }
      const evt = parsed as { sessionID?: string };
      if (typeof evt.sessionID === 'string' && !capturedSession) capturedSession = evt.sessionID;
      const norm = normalizeEvent(parsed, 'chat', seq++);
      if (!norm) return;
      if (norm.type === 'text') emit({ type: 'text', text: norm.text ?? '', opencodeSessionId: capturedSession });
      else if (norm.type === 'reasoning') emit({ type: 'reasoning', text: norm.text ?? '', opencodeSessionId: capturedSession });
      else if (norm.type === 'tool') emit({ type: 'tool', tool: norm.tool, opencodeSessionId: capturedSession });
      else if (norm.type === 'step_start' || norm.type === 'step_finish')
        emit({ type: 'step', text: norm.type, opencodeSessionId: capturedSession });
      else if (norm.type === 'error') emit({ type: 'error', text: norm.text ?? 'error', opencodeSessionId: capturedSession });
    };

    child.stdout?.on('data', (chunk: Buffer) => {
      buffer += chunk.toString('utf8');
      let idx = buffer.indexOf('\n');
      while (idx >= 0) {
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        handleLine(line);
        idx = buffer.indexOf('\n');
      }
    });
    child.on('error', () => {
      done = true;
      code = 1;
      wake?.();
      wake = null;
    });
    child.on('close', (c) => {
      if (buffer.trim().length > 0) handleLine(buffer.trim());
      code = c ?? 0;
      done = true;
      wake?.();
      wake = null;
    });

    while (!done || queue.length > 0) {
      if (queue.length === 0) {
        await new Promise<void>((resolve) => {
          wake = resolve;
        });
        continue;
      }
      yield queue.shift()!;
    }
    if (code !== 0) throw new Error(`OpenCode arquitecto terminó con código ${code}`);
  }
}

export type { ModelRef };
