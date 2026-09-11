import { randomUUID } from 'node:crypto';
import type { QualityGateResult } from '@epsilon/contracts';

export interface BrowserQaInput {
  runId: string;
  url: string;
  threshold?: number;
}

interface PlaywrightPage {
  on: (event: string, cb: (arg: { type: () => string; text: () => string }) => void) => void;
  goto: (url: string, opts: { waitUntil: string; timeout: number }) => Promise<{ ok: () => boolean; status: () => number } | null>;
  title: () => Promise<string>;
  locator: (sel: string) => { count: () => Promise<number> };
}
interface PlaywrightBrowser {
  newPage: () => Promise<PlaywrightPage>;
  close: () => Promise<void>;
}

/**
 * Self-QA de navegador (docs/23). Usa Playwright si está instalado; si no,
 * cae a una verificación HTTP. Keyless. Produce un QualityGateResult.
 */
export async function runBrowserQa(input: BrowserQaInput): Promise<QualityGateResult> {
  const threshold = input.threshold ?? 85;
  const findings: QualityGateResult['findings'] = [];
  let engine = 'http';
  let score = 0;
  let title = '';
  let details: Record<string, unknown> = {};

  // Intento con Playwright (import dinámico: sin dependencia dura).
  try {
    const moduleName = 'playwright';
    const mod = (await import(moduleName)) as { chromium: { launch: (opts?: unknown) => Promise<PlaywrightBrowser> } };
    engine = 'playwright';
    const browser = await mod.chromium.launch({ headless: true });
    const page = await browser.newPage();
    const errors: string[] = [];
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const res = await page.goto(input.url, { waitUntil: 'networkidle', timeout: 20000 });
    title = await page.title();
    const h1 = await page.locator('h1').count();
    const main = await page.locator('main').count();
    const imgsNoAlt = await page.locator('img:not([alt])').count();
    await browser.close();

    let s = 100;
    if (!res || !res.ok()) {
      s -= 40;
      findings.push({ id: 'http', severity: 'blocker', title: `HTTP ${res?.status() ?? '?'}`, surface: input.url });
    }
    if (!title) {
      s -= 10;
      findings.push({ id: 'title', severity: 'medium', title: 'Sin <title>', surface: input.url });
    }
    if (h1 === 0) {
      s -= 10;
      findings.push({ id: 'h1', severity: 'medium', title: 'Sin <h1>', surface: input.url });
    }
    if (main === 0) {
      s -= 5;
      findings.push({ id: 'main', severity: 'low', title: 'Sin landmark <main>', surface: input.url });
    }
    if (imgsNoAlt > 0) {
      s -= Math.min(20, imgsNoAlt * 2);
      findings.push({ id: 'alt', severity: 'high', title: `${imgsNoAlt} imágenes sin alt`, surface: input.url });
    }
    if (errors.length > 0) {
      s -= Math.min(20, errors.length * 3);
      findings.push({ id: 'console', severity: 'high', title: `${errors.length} errores de consola`, surface: errors[0]?.slice(0, 120) ?? '' });
    }
    score = Math.max(0, s);
    details = { h1, main, imgsNoAlt, consoleErrors: errors.length };
  } catch {
    // Fallback HTTP (sin navegador).
    try {
      const res = await fetch(input.url, { signal: AbortSignal.timeout(10000) });
      const html = await res.text();
      title = (html.match(/<title>([^<]*)<\/title>/i)?.[1] ?? '').trim();
      let s = res.ok ? 80 : 30;
      if (!title) {
        s -= 10;
        findings.push({ id: 'title', severity: 'medium', title: 'Sin <title>', surface: input.url });
      }
      if (!/<main/i.test(html)) {
        s -= 5;
        findings.push({ id: 'main', severity: 'low', title: 'Sin landmark <main>', surface: input.url });
      }
      const imgsNoAlt = (html.match(/<img(?![^>]*\balt=)[^>]*>/gi) ?? []).length;
      if (imgsNoAlt > 0) {
        s -= Math.min(20, imgsNoAlt * 2);
        findings.push({ id: 'alt', severity: 'high', title: `${imgsNoAlt} imágenes sin alt`, surface: input.url });
      }
      score = Math.max(0, s);
      details = { imgsNoAlt };
    } catch (err) {
      findings.push({ id: 'unreachable', severity: 'blocker', title: `No se pudo cargar ${input.url}`, surface: err instanceof Error ? err.message : '' });
      score = 0;
    }
  }

  return {
    id: randomUUID(),
    buildRunId: input.runId,
    hadesRunId: engine,
    healthScore: score,
    threshold,
    passed: score >= threshold,
    dimensions: { architecture: score, visual: score, feedback: score, accessibility: score },
    findings,
    attempt: 1,
    createdAt: new Date().toISOString(),
  };
}
