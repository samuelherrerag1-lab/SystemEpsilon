/**
 * Embeddings locales (keyless). Intenta Ollama (`/api/embeddings`) y, si no hay
 * modelo de embeddings disponible, usa un embedding determinista por hashing
 * (bag-of-words) que siempre funciona sin red ni claves.
 */
const OLLAMA = process.env.OLLAMA_BASE_URL ?? 'http://127.0.0.1:11434';
const MODEL = process.env.EMBEDDING_MODEL ?? 'nomic-embed-text';

export type EmbeddingSource = 'ollama' | 'hash';
export interface EmbedResult {
  vector: number[];
  source: EmbeddingSource;
}

export function hashEmbedding(text: string, dim = 256): number[] {
  const vec = new Array<number>(dim).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúñ\s]/gi, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 1);
  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i += 1) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    vec[Math.abs(h) % dim] += 1;
  }
  const norm = Math.sqrt(vec.reduce((a, b) => a + b * b, 0)) || 1;
  return vec.map((v) => v / norm);
}

let ollamaAvailable: boolean | null = null;

export async function embedText(text: string): Promise<EmbedResult> {
  if (ollamaAvailable !== false) {
    try {
      const res = await fetch(`${OLLAMA}/api/embeddings`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: MODEL, prompt: text }),
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        const data = (await res.json()) as { embedding?: number[] };
        if (Array.isArray(data.embedding) && data.embedding.length > 0) {
          ollamaAvailable = true;
          return { vector: data.embedding, source: 'ollama' };
        }
      }
      ollamaAvailable = false;
    } catch {
      ollamaAvailable = false;
    }
  }
  return { vector: hashEmbedding(text), source: 'hash' };
}

export function cosine(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < n; i += 1) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  return dot / ((Math.sqrt(na) || 1) * (Math.sqrt(nb) || 1));
}
