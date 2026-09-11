/**
 * scripts/check-boundaries.ts — Ley 5: verifica que el dominio no dependa de infraestructura.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd(), 'packages');
const FORBIDDEN_IN_DOMAIN = ['hono', 'drizzle-orm', 'node:child_process', 'node:fs', '@opencode-ai/sdk', 'pg'];

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) out.push(...walk(full));
    else if (full.endsWith('.ts') && !full.endsWith('.test.ts')) out.push(full);
  }
  return out;
}

function main(): void {
  const domainDir = path.join(ROOT, 'domain', 'src');
  const violations: string[] = [];

  for (const file of walk(domainDir)) {
    const content = readFileSync(file, 'utf8');
    for (const dep of FORBIDDEN_IN_DOMAIN) {
      if (content.includes(`from '${dep}`) || content.includes(`from "${dep}`)) {
        violations.push(`${path.relative(process.cwd(), file)} importa ${dep}`);
      }
    }
  }

  if (violations.length > 0) {
    console.error('✗ Violaciones de frontera (Ley 5):');
    for (const v of violations) console.error(`  - ${v}`);
    process.exitCode = 1;
    return;
  }
  console.log('✓ Fronteras OK: el dominio no importa infraestructura.');
}

main();
