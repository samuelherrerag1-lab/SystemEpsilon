import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import type { VaultEdge, VaultNode } from '@epsilon/contracts';

/**
 * Indexador de código ligero (keyless, offline). Extrae símbolos (funciones,
 * clases, interfaces, tipos) por heurística y los expone como nodos del Vault,
 * enlazados a su archivo. Alternativa autocontenida a `codebase-memory-mcp`.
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
const MAX_SYMBOLS_PER_FILE = 40;

export interface CodeIndex {
  nodes: VaultNode[];
  edges: VaultEdge[];
  fileCount: number;
  symbolCount: number;
}

interface Symbol {
  name: string;
  kind: string;
  line: number;
}

function walk(dir: string, rel: string, out: string[]): void {
  if (out.length >= MAX_FILES) return;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (out.length >= MAX_FILES) return;
    if (entry.name.startsWith('.') && entry.name !== '.') {
      if (IGNORED.has(entry.name)) continue;
    }
    if (IGNORED.has(entry.name)) continue;
    const abs = path.join(dir, entry.name);
    const childRel = rel ? `${rel}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(abs, childRel, out);
    else if (entry.isFile() && EXTENSIONS.has(path.extname(entry.name))) out.push(childRel);
  }
}

function extractSymbols(content: string): Symbol[] {
  const lines = content.split(/\r?\n/);
  const out: Symbol[] = [];
  for (let i = 0; i < lines.length && out.length < MAX_SYMBOLS_PER_FILE; i += 1) {
    const line = lines[i]!;
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^\s*export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/))) out.push({ name: m[1]!, kind: 'function', line: i + 1 });
    else if ((m = line.match(/^\s*(?:export\s+)?(?:abstract\s+)?class\s+([A-Za-z0-9_$]+)/))) out.push({ name: m[1]!, kind: 'class', line: i + 1 });
    else if ((m = line.match(/^\s*export\s+(?:const|let|var)\s+([A-Za-z0-9_$]+)\s*=/))) out.push({ name: m[1]!, kind: 'const', line: i + 1 });
    else if ((m = line.match(/^\s*export\s+interface\s+([A-Za-z0-9_$]+)/))) out.push({ name: m[1]!, kind: 'interface', line: i + 1 });
    else if ((m = line.match(/^\s*export\s+type\s+([A-Za-z0-9_$]+)/))) out.push({ name: m[1]!, kind: 'type', line: i + 1 });
    else if ((m = line.match(/^\s*def\s+([A-Za-z0-9_]+)/))) out.push({ name: m[1]!, kind: 'function', line: i + 1 });
  }
  return out;
}

export function indexCode(projectPath: string, projectId: string, includeSymbols = true): CodeIndex {
  const files: string[] = [];
  walk(projectPath, '', files);
  const nodes: VaultNode[] = [];
  const edges: VaultEdge[] = [];
  let symbolCount = 0;

  for (const rel of files) {
    const abs = path.join(projectPath, rel);
    let content = '';
    try {
      content = readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    const fileId = `file:${projectId}:${rel}`;
    nodes.push({ id: fileId, type: 'file', label: rel, subtitle: 'archivo', tags: ['file', 'code'], meta: { path: rel } });
    if (!includeSymbols) continue;
    for (const sym of extractSymbols(content)) {
      const symId = `code:${projectId}:${rel}:${sym.name}`;
      nodes.push({
        id: symId,
        type: 'code',
        label: sym.name,
        subtitle: `${sym.kind} · ${rel}:${sym.line}`,
        tags: ['code', sym.kind],
        meta: { kind: sym.kind, file: rel, line: sym.line },
      });
      edges.push({ id: `${fileId}=>${symId}`, from: fileId, to: symId, label: 'define' });
      symbolCount += 1;
    }
  }

  return { nodes, edges, fileCount: files.length, symbolCount };
}
