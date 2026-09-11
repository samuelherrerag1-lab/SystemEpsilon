/**
 * scripts/dogfood.ts — QA end-to-end real de SystemEpsilon sobre el proyecto demo Gastos-CLI.
 * Convierte con el Arquitecto como si fuera el usuario, genera spec/plan, construye y verifica.
 *
 * Requiere la API en DOGFOOD_BASE (default http://127.0.0.1:8800) y un modelo free en los RoleBindings.
 */
const BASE = process.env.DOGFOOD_BASE ?? 'http://127.0.0.1:8800';
const PROJECT_PATH = process.env.DOGFOOD_PROJECT ?? 'C:\\Users\\USUARIO\\Documents\\Samuel\\Gastos-CLI';
const MODEL = process.env.DOGFOOD_MODEL ?? 'z-ai/glm-5.3-free';
const PROVIDER = process.env.DOGFOOD_PROVIDER ?? 'tokenrouter';

const log = (m: string): void => console.log(m);
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function req(path: string, init?: RequestInit, timeoutMs = 320_000): Promise<unknown> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path} → ${res.status}: ${text.slice(0, 300)}`);
  return text.length > 0 ? JSON.parse(text) : null;
}
const get = (p: string, t?: number) => req(p, undefined, t);
const post = (p: string, body: unknown, t?: number) => req(p, { method: 'POST', body: JSON.stringify(body ?? {}) }, t);
const put = (p: string, body: unknown) => req(p, { method: 'PUT', body: JSON.stringify(body ?? {}) });

interface ChatPayload {
  userMessage: { content: string };
  architectMessage: { content: string; specCandidate: boolean };
  phase: string;
  usedFallback: boolean;
}

async function chat(sessionId: string, message: string): Promise<ChatPayload> {
  const res = await fetch(`${BASE}/api/sessions/${sessionId}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message }),
    signal: AbortSignal.timeout(400_000),
  });
  if (!res.ok || !res.body) throw new Error(`chat → ${res.status}`);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let assistant = '';
  let done: ChatPayload | null = null;
  for (;;) {
    const { done: end, value } = await reader.read();
    if (end) break;
    buf += dec.decode(value, { stream: true });
    let idx = buf.indexOf('\n\n');
    while (idx >= 0) {
      const raw = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      let event = 'message';
      let data = '';
      for (const line of raw.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) data += line.slice(5).trim();
      }
      if (data) {
        if (event === 'token') assistant += (JSON.parse(data) as { text: string }).text;
        else if (event === 'done') done = JSON.parse(data) as ChatPayload;
      }
      idx = buf.indexOf('\n\n');
    }
  }
  if (!done) throw new Error('chat sin evento done');
  return { ...done, architectMessage: { ...done.architectMessage, content: done.architectMessage.content || assistant } };
}

interface RunDto {
  runId: string;
  phase: string;
  modifiedFiles: string[];
}
interface GateDto {
  healthScore: number;
  threshold: number;
  passed: boolean;
  attempt: number;
  hadesRunId: string;
  findings: Array<{ severity: string; title: string }>;
}

async function waitRun(runId: string, timeoutMs = 700_000): Promise<RunDto> {
  const start = Date.now();
  for (;;) {
    const run = (await get(`/api/builds/${runId}`)) as RunDto;
    if (['completed', 'failed'].includes(run.phase) || Date.now() - start > timeoutMs) return run;
    await sleep(2500);
  }
}

async function main(): Promise<void> {
  log('══ QA end-to-end de SystemEpsilon ══');
  const meta = (await get('/api/meta')) as { keyless: boolean; persistence: string; transport: string };
  log(`meta: keyless=${meta.keyless} persistence=${meta.persistence} transport=${meta.transport}`);

  for (const role of ['architect', 'planner', 'builder']) {
    await put(`/api/roles/${role}`, { providerId: PROVIDER, modelId: MODEL });
  }
  log(`roles → ${PROVIDER}/${MODEL}`);

  const project = (await post('/api/projects', { name: 'Gastos-CLI', rootPath: PROJECT_PATH })) as { id: string };
  log(`proyecto: ${project.id}`);

  const session = (await post('/api/sessions', { projectId: project.id })) as { id: string };
  log(`sesión: ${session.id}`);

  // ── Conversación con el Arquitecto (como el usuario) ────────────────
  const fast = process.env.DOGFOOD_FAST === 'true';
  if (fast) {
    log('\n(DOGFOOD_FAST: se omite la conversación; se usa una spec concreta)');
  } else {
    const turns = [
      'Quiero una CLI en TypeScript llamada Gastos-CLI que registre gastos (monto y descripción) en un archivo JSON local, con comandos `add` y `list`, y una función `total()` que sume los montos.',
      'Criterios de aceptación: los tests con vitest cubren add/list/total; la persistencia usa un archivo gastos.json; sin dependencias externas de runtime. No tengo más preguntas abiertas.',
      'Perfecto, genera la especificación técnica formal.',
    ];
    let last: ChatPayload | null = null;
    for (const [i, msg] of turns.entries()) {
      log(`\n── Usuario (turno ${i + 1}) ──\n${msg}`);
      last = await chat(session.id, msg);
      const short = last.architectMessage.content.replace(/\s+/g, ' ').slice(0, 400);
      log(`── Arquitecto (fase ${last.phase}${last.usedFallback ? ', FALLBACK' : ''}) ──\n${short}`);
    }
  }

  // Spec: en modo rápido se envía concreta; en normal se deriva de la conversación.
  const spec = (await post(`/api/sessions/${session.id}/spec`, fast
    ? {
        title: 'Utilidad sum(a, b) en Gastos-CLI',
        problem: 'Agregar una función sum(a, b) en src/math.ts, exportarla desde src/index.ts y cubrirla con un test de vitest.',
        acceptanceCriteria: [
          { id: 'ac1', statement: 'sum(2,3) devuelve 5.', verifiableBy: 'test' },
          { id: 'ac2', statement: 'src/index.ts exporta sum.', verifiableBy: 'build' },
        ],
        dataContracts: [],
        edgeCases: [],
        outOfScope: ['CLI completa de gastos'],
        openQuestions: [],
        rawMarkdown: '# Utilidad sum\nAgregar src/math.ts con sum(a,b), exportarla y testearla.',
      }
    : {})) as { id: string; title: string };
  log(`\nspec: ${spec.id} (${spec.title})`);

  log('\n── Generar plan (planner) ──');
  const planRes = (await post('/api/plans', { specId: spec.id })) as { plan: { id: string; summary: string; steps: Array<{ title: string; filesToTouch: string[] }> } };
  const plan = planRes.plan;
  log(`plan: ${plan.id} · ${plan.summary}`);
  plan.steps.forEach((s, i) => log(`  ${i + 1}. ${s.title} [${s.filesToTouch.join(', ') || 'n/a'}]`));

  await post(`/api/plans/${plan.id}/approve`, {});
  log('plan aprobado');

  log('\n── Build (builder) ──');
  const build = (await post('/api/builds', { planId: plan.id })) as { runId: string };
  log(`run: ${build.runId}`);
  const run = await waitRun(build.runId);
  log(`estado: ${run.phase} · modificados: ${run.modifiedFiles.join(', ') || '(ninguno)'}`);
  if (run.phase !== 'completed') {
    log('✗ El build no completó; no se puede verificar (comportamiento correcto de Epsilon).');
    process.exitCode = 1;
    return;
  }

  log('\n── Verificación interna (Epsilon) ──');
  let gate = (await post(`/api/builds/${build.runId}/verify`, { autoCorrect: true })) as GateDto;
  log(`gate: ${gate.healthScore}/${gate.threshold} passed=${gate.passed} fuente=${gate.hadesRunId}`);
  gate.findings.forEach((f) => log(`  [${f.severity}] ${f.title}`));

  if (!gate.passed) {
    log('\n── Auto-corrección en curso; esperando re-verificación… ──');
    const start = Date.now();
    let prev = gate.attempt;
    while (Date.now() - start < 240_000) {
      await sleep(5000);
      const g = (await get(`/api/builds/${build.runId}/gate`)) as GateDto;
      if (g.attempt !== prev || g.passed) {
        prev = g.attempt;
        log(`  intento ${g.attempt}: ${g.healthScore}/${g.threshold} passed=${g.passed}`);
      }
      if (g.passed || g.attempt >= 3) {
        gate = g;
        break;
      }
    }
  }

  log('\n══ RESULTADO ══');
  log(`build: ${run.phase}`);
  log(`verificación: ${gate.healthScore}/${gate.threshold} → ${gate.passed ? 'APROBADO ✅' : 'NO APROBADO ❌'}`);
}

main().catch((err) => {
  console.error('\n✗ Dogfood falló:', err instanceof Error ? err.message : err);
  process.exitCode = 1;
});
