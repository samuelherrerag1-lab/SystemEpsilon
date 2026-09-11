/**
 * scripts/verify-probe.ts — Prueba la compuerta interna de Epsilon sobre un proyecto temporal.
 * No depende de Hades ni de la red.
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { InternalVerificationGate } from '@epsilon/verification';

async function main(): Promise<void> {
  const dir = path.join(process.env.TEMP ?? process.env.TMP ?? '.', 'epsilon-verify-probe');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(
    path.join(dir, 'package.json'),
    JSON.stringify(
      { name: 'epsilon-verify-probe', private: true, scripts: { typecheck: 'node -e "process.exit(0)"' } },
      null,
      2,
    ),
  );

  const gate = new InternalVerificationGate();
  const result = await gate.verify({ runId: 'probe-run', projectPath: dir, threshold: 85 });
  console.log(JSON.stringify(result, null, 2));
  rmSync(dir, { recursive: true, force: true });
}

void main();
