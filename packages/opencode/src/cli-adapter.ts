import { spawn } from 'node:child_process';
import type { StreamEvent } from '@epsilon/contracts';
import type {
  AgentInfo,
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

export interface CliOptions {
  bin?: string;
  cwdFallback?: string;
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
export class OpencodeCliAdapter implements ModelCatalogPort, PlanningAgentPort, ExecutionAgentPort {
  constructor(private readonly options: CliOptions = {}) {}

  private get bin(): string {
    return this.options.bin ?? process.env.OPENCODE_BIN ?? 'opencode';
  }

  private run(args: string[], cwd: string, onLine?: (line: string) => void): Promise<RunResult> {
    return new Promise((resolve, reject) => {
      const child = spawn(this.bin, args, {
        cwd,
        shell: this.bin === 'opencode',
        windowsHide: true,
        env: { ...process.env, OPENCODE: '1' },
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
    const args = ['run', '--agent', input.agent ?? 'epsilon-planner', '--format', 'json', '--dir', input.projectPath];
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
    });
    if (code !== 0) throw new Error(`OpenCode plan terminó con código ${code}`);
    const raw = texts.join('\n').trim();
    const draft = parsePlan(raw);
    return { draft, raw };
  }

  async executeBuild(input: BuildInput, sink: EventSink): Promise<BuildResult> {
    const args = ['run', '--agent', input.agent ?? 'epsilon-builder', '--format', 'json', '--dir', input.workdir];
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
    });
    sink({ runId: input.runId, seq, type: 'done', at: new Date().toISOString() } as StreamEvent);
    return { modifiedFiles: [...modified], exitCode: code };
  }

  async abort(): Promise<void> {
    // El CLI por corrida no expone abort remoto; se gestiona matando el PID rastreado.
    return Promise.resolve();
  }
}

export type { ModelRef };
