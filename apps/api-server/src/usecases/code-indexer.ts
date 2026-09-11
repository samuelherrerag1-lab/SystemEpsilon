import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { VaultEdge, VaultNode } from '@epsilon/contracts';

/**
 * Indexador de código (keyless, offline). Extrae símbolos (funciones, clases,
 * interfaces, tipos) y sus **relaciones**: define, llama, importa y hereda.
 * Alternativa autocontenida a `codebase-memory-mcp`.
 */
const IGNORED = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.vite',
  '.turbo',
  '.pnpm-store',
  '.epsilon',
]);
const EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py']);
const MAX_FILES = 300;
const MAX_SYMBOLS_PER_FILE = 60;
const MAX_CALL_EDGES = 2500;
const KEYWORDS = new Set([
  'if', 'for', 'while', 'switch', 'catch', 'return', 'function', 'class', 'new', 'typeof', 'await',
  'super', 'this', 'import', 'export', 'console', 'require', 'Promise', 'Object', 'Array', 'Math', 'JSON', 'Number', 'String', 'Boolean',
]);

interface Sym {
  name: string;
  kind: string;
  line: number; // 1-based
}
interface FileEntry {
  rel: string;
  abs: string;
  content: string;
  symbols: Sym[];
}

export interface CodeIndex {
  nodes: VaultNode[];
  edges: VaultEdge[];
  fileCount: number;
  symbolCount: number;
  callEdges: number;
  importEdges: number;
}

async function walk(dir: string, rel: string, out: string[]): Promise<void> {
  if (out.length >= MAX_FILES) return;
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) return;
    if (IGNORED.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) await walk(abs, childRel, out);
    else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name))) out.push(childRel);
  }
}

function extractSymbols(content: string): Sym[] {
  const lines = content.split(/\r?\n/);
  const out: Sym[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < lines.length && out.length < MAX_SYMBOLS_PER_FILE; i += 1) {
    const line = lines[i]!;
    let m: RegExpMatchArray | null;
    let sym: Sym | null = null;
    if ((m = line.match(/^\s*export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/))) sym = { name: m[1]!, kind: 'function', line: i + 1 };
    else if ((m = line.match(/^\s*(?:export\s+)?(?:default\s+)?(?:abstract\s+)?class\s+([A-Za-z0-9_$]+)/))) sym = { name: m[1]!, kind: 'class', line: i + 1 };
    else if ((m = line.match(/^\s*export\s+(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=/))) sym = { name: m[1]!, kind: 'const', line: i + 1 };
    else if ((m = line.match(/^\s*(?:export\s+)?interface\s+([A-Za-z0-9_$]+)/))) sym = { name: m[1]!, kind: 'interface', line: i + 1 };
    else if ((m = line.match(/^\s*(?:export\s+)?type\s+([A-Za-z0-9_$]+)\s*=/))) sym = { name: m[1]!, kind: 'type', line: i + 1 };
    else if ((m = line.match(/^\s*(?:async\s+)?function\s+([A-Za-z0-9_$]+)/))) sym = { name: m[1]!, kind: 'function', line: i + 1 };
    else if ((m = line.match(/^\s*def\s+([A-Za-z0-9_]+)/))) sym = { name: m[1]!, kind: 'function', line: i + 1 };
    if (sym && !seen.has(`${sym.kind}:${sym.name}:${sym.line}`)) {
      seen.add(`${sym.kind}:${sym.name}:${sym.line}`);
      out.push(sym);
    }
  }
  return out;
}

function resolveImport(fromRel: string, spec: string, files: Map<string, string>): string | null {
  if (!spec.startsWith('.')) return null;
  const fromDir = path.posix.dirname(fromRel);
  const base = path.posix.normalize(path.posix.join(fromDir, spec));
  const stripped = base.replace(/\.(js|jsx|mjs|cjs|ts|tsx)$/, '');
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    `${base}.js`,
    `${base}.jsx`,
    `${base}.mjs`,
    `${stripped}.ts`,
    `${stripped}.tsx`,
    `${base}/index.ts`,
    `${base}/index.tsx`,
    `${base}/index.js`,
  ];
  for (const c of candidates) if (files.has(c)) return c;
  return null;
}

export async function indexCode(projectPath: string, projectId: string, includeSymbols = true): Promise<CodeIndex> {
  const files: string[] = [];
  await walk(projectPath, '', files);

  const entries: FileEntry[] = [];
  const fileSet = new Map<string, string>();
  for (const rel of files) {
    let content = '';
    try {
      content = await readFile(path.join(projectPath, rel), 'utf8');
    } catch {
      continue;
    }
    const symbols = includeSymbols ? extractSymbols(content) : [];
    entries.push({ rel, abs: path.join(projectPath, rel), content, symbols });
    fileSet.set(rel, rel);
  }

  const nodes: VaultNode[] = [];
  const edges: VaultEdge[] = [];
  const edgeIds = new Set<string>();
  const addEdge = (from: string, to: string, label: string): boolean => {
    const id = `${from}=>${to}:${label}`;
    if (edgeIds.has(id)) return true;
    edgeIds.add(id);
    edges.push({ id, from, to, label });
    return edges.length < MAX_CALL_EDGES;
  };

  // Índice global nombre → symbolId (primera aparición gana).
  const globalSymbol = new Map<string, string>();
  const fileId = (rel: string): string => `file:${projectId}:${rel}`;
  const symId = (rel: string, sym: Sym): string => `code:${projectId}:${rel}:${sym.name}:${sym.line}`;

  if (includeSymbols) {
    for (const entry of entries) {
      for (const sym of entry.symbols) {
        if (!globalSymbol.has(sym.name)) globalSymbol.set(sym.name, symId(entry.rel, sym));
      }
    }
  }

  const fileLines = (rel: string): string[] => entries.find((e) => e.rel === rel)!.content.split(/\r?\n/);

  for (const entry of entries) {
    nodes.push({ id: fileId(entry.rel), type: 'file', label: entry.rel, subtitle: 'archivo', tags: ['file', 'code'], meta: { path: entry.rel } });

    if (!includeSymbols) continue;

    for (let s = 0; s < entry.symbols.length; s += 1) {
      const sym = entry.symbols[s]!;
      const id = symId(entry.rel, sym);
      nodes.push({
        id,
        type: 'code',
        label: sym.name,
        subtitle: `${sym.kind} · ${entry.rel}:${sym.line}`,
        tags: ['code', sym.kind],
        meta: { kind: sym.kind, file: entry.rel, line: sym.line },
      });
      addEdge(fileId(entry.rel), id, 'define');

      // Cuerpo del símbolo: de su línea hasta el siguiente símbolo (o fin).
      const nextLine = entry.symbols[s + 1]?.line ?? Number.MAX_SAFE_INTEGER;
      const body = fileLines(entry.rel)
        .slice(sym.line, Math.min(nextLine - 1, sym.line + 200))
        .join('\n');

      // Llamadas: nombre( → símbolo conocido (evita keywords y el propio nombre).
      const calls = new Set<string>();
      for (const call of body.matchAll(/\b([A-Za-z_$][\w$]*)\s*\(/g)) {
        const name = call[1]!;
        if (KEYWORDS.has(name) || name === sym.name) continue;
        const target = globalSymbol.get(name);
        if (target && target !== id) calls.add(target);
      }
      for (const target of [...calls].slice(0, 20)) addEdge(id, target, 'calls');

      // Herencia / implementación.
      const declLine = fileLines(entry.rel)[sym.line - 1] ?? '';
      const ext = declLine.match(/\bextends\s+([A-Za-z0-9_$]+)/) ?? declLine.match(/\bimplements\s+([A-Za-z0-9_$]+)/);
      if (ext) {
        const target = globalSymbol.get(ext[1]!);
        if (target && target !== id) addEdge(id, target, 'extends');
      }
    }

    // Imports entre archivos.
    for (const imp of entry.content.matchAll(/(?:from|require)\s*\(?\s*['"]([^'"]+)['"]/g)) {
      const targetRel = resolveImport(entry.rel, imp[1]!, fileSet);
      if (targetRel && targetRel !== entry.rel) addEdge(fileId(entry.rel), fileId(targetRel), 'imports');
    }
  }

  return {
    nodes,
    edges,
    fileCount: entries.length,
    symbolCount: nodes.filter((n) => n.type === 'code').length,
    callEdges: edges.filter((e) => e.label === 'calls').length,
    importEdges: edges.filter((e) => e.label === 'imports').length,
  };
}
