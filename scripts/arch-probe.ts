/**
 * scripts/arch-probe.ts — Prueba directa del Arquitecto (adaptador CLI) con sesión persistente.
 */
import { OpencodeCliAdapter } from '@epsilon/opencode';

const PROJECT = process.env.ARCH_PROJECT ?? 'C:\\Users\\USUARIO\\Documents\\Samuel\\Gastos-CLI';
const CONFIG_DIR = process.env.OPENCODE_CONFIG_DIR ?? 'C:\\Users\\USUARIO\\Documents\\Samuel\\SystemEpsilon\\.opencode';
const model = { providerId: 'tokenrouter', modelId: 'z-ai/glm-5.3-free' };

async function turn(message: string, opencodeSessionId?: string): Promise<{ text: string; session?: string }> {
  const adapter = new OpencodeCliAdapter({ configDir: CONFIG_DIR });
  let text = '';
  let session = opencodeSessionId;
  for await (const chunk of adapter.chatArchitectStream({ projectPath: PROJECT, message, agent: 'epsilon-architect', model, opencodeSessionId })) {
    text += chunk.text;
    if (chunk.opencodeSessionId) session = chunk.opencodeSessionId;
  }
  return { text, session };
}

async function main(): Promise<void> {
  console.log('── Turno 1 ──');
  const t1 = await turn('Quiero una CLI en TypeScript llamada Gastos-CLI que registre gastos (monto y descripcion) en un archivo JSON local, con comandos add y list, y una funcion total().');
  console.log(`session: ${t1.session}`);
  console.log(`arquitecto: ${t1.text.replace(/\s+/g, ' ').slice(0, 500)}`);

  console.log('\n── Turno 2 (misma sesión) ──');
  const t2 = await turn('Criterio de aceptacion: tests cubren add/list/total, persistencia en gastos.json, sin dependencias externas. No hay preguntas abiertas.', t1.session);
  console.log(`session: ${t2.session}`);
  console.log(`arquitecto: ${t2.text.replace(/\s+/g, ' ').slice(0, 500)}`);
}

main().catch((e) => {
  console.error('✗', e instanceof Error ? e.message : e);
  process.exitCode = 1;
});
