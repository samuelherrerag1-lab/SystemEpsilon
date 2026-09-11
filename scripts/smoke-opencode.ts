/**
 * scripts/smoke-opencode.ts — Verificación segura de F0.
 *
 * NO arranca servidores ni termina procesos. Solo:
 *  - reporta la versión del CLI de OpenCode (si está instalado),
 *  - consulta la salud del servidor de OpenCode (si responde),
 *  - imprime el checklist de descubrimiento de F0.
 *
 * Regla operativa: nunca matar procesos `opencode` (puede ser la sesión del usuario).
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

async function cliVersion(bin: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(bin, ['--version'], { windowsHide: true, shell: bin === 'opencode' });
    return stdout.trim();
  } catch {
    return null;
  }
}

async function serverHealth(url: string): Promise<unknown | null> {
  try {
    const res = await fetch(`${url}/global/health`, { signal: AbortSignal.timeout(2000) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const bin = process.env.OPENCODE_BIN ?? 'opencode';
  const url = process.env.OPENCODE_SERVER_URL ?? 'http://127.0.0.1:4096';

  console.log('── SystemEpsilon · F0 smoke ─────────────────────────');
  console.log(`CLI   : ${bin}`);
  console.log(`Server: ${url}`);
  console.log('');

  const version = await cliVersion(bin);
  console.log(version ? `✓ OpenCode CLI detectado: ${version}` : '✗ OpenCode CLI no encontrado en PATH');

  const health = await serverHealth(url);
  console.log(health ? `✓ Servidor de OpenCode saludable: ${JSON.stringify(health)}` : '· Servidor de OpenCode no responde (se usará CLI como fallback)');

  console.log('');
  console.log('Checklist F0 (ejecutar manualmente en un puerto dedicado):');
  console.log('  [ ] GET /config/providers  → registro de modelos');
  console.log('  [ ] GET /agent             → agentes epsilon-* visibles');
  console.log('  [ ] GET /event             → tipos reales de eventos');
  console.log('  [ ] POST /session/:id/message con model → hot-swap por turno');
  console.log('  [ ] format json_schema      → structured_output');
  console.log('  [ ] GET /session/:id/diff   → diffs');
  console.log('');
  console.log('IMPORTANTE: no matar procesos opencode por nombre.');
}

void main();
