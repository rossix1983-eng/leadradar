// Deterministic local text embedder. A signed feature-hashing vectorizer (no
// external API) so the same vectors feed Qdrant or the in-memory store and
// tests are reproducible across backends.
export const EMBEDDING_DIM = 256;

// FNV-1a 32-bit hash.
function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^0-9a-zàâäéèêëïîôöùûüç]+/i)
    .filter((t) => t.length > 0);
}

// Maps text to a unit-length vector of fixed dimension using signed feature
// hashing. Empty / token-less text yields a zero vector.
export function embed(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  for (const token of tokenize(text)) {
    const h = fnv1a(token);
    const idx = h % EMBEDDING_DIM;
    const sign = h >>> 31 === 1 ? -1 : 1; // top bit → sign, reduces collisions
    v[idx] += sign;
  }
  let norm = 0;
  for (const x of v) norm += x * x;
  norm = Math.sqrt(norm);
  if (norm === 0) return v;
  for (let i = 0; i < v.length; i++) v[i] /= norm;
  return v;
}

// Cosine similarity. Inputs need not be normalised.
export function cosine(a: number[], b: number[]): number {
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  if (na === 0 || nb === 0) return 0;
  return dot / (Math.sqrt(na) * Math.sqrt(nb));
}
