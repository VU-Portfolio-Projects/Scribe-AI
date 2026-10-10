/**
 * Text handling for retrieval and citation: sentence splitting with exact
 * character offsets, tokenising, and BM25 scoring. Offsets matter: every
 * citation points at an exact span of the source, and that span is checked.
 */

export interface Span {
  start: number; // inclusive
  end: number; // exclusive
  text: string;
}

const ABBREV = /\b(?:Dr|Mr|Mrs|Ms|St|No|vs|etc|e\.g|i\.e|approx|Rs)\.$/i;

/** Splits into sentences, keeping each sentence's exact position in the original text. */
export function sentences(text: string): Span[] {
  const out: Span[] = [];
  let start = 0;
  const push = (end: number) => {
    const raw = text.slice(start, end);
    const lead = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (trimmed.length > 1) out.push({ start: start + lead, end: start + lead + trimmed.length, text: trimmed });
  };
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (ch === "\n" && text[i + 1] === "\n") {
      push(i);
      start = i + 2;
      i++;
      continue;
    }
    if (ch === "." || ch === "!" || ch === "?") {
      // Don't split decimals (2.1°C), abbreviations, or before a closing quote.
      const next = text[i + 1] ?? "";
      if (/\d/.test(text[i - 1] ?? "") && /\d/.test(next)) continue;
      if (ABBREV.test(text.slice(Math.max(0, i - 6), i + 1))) continue;
      let end = i + 1;
      while (text[end] === '"' || text[end] === "”" || text[end] === "'" || text[end] === ")") end++;
      if (end >= text.length || /\s/.test(text[end]!)) {
        push(end);
        start = end;
        i = end - 1;
      }
    }
  }
  if (start < text.length) push(text.length);
  return out;
}

const STOP = new Set(
  "a an and are as at be been but by can could did do does for from had has have how i if in into is it its may more most much of on or our said say says should so than that the their them there these they this those to was we were what when where which who why will with would you your about after before between over under up down out also not no any all each than then".split(" "),
);

/** Very light stemming: enough that "roofs" finds "roof" and "cooled" finds "cool". */
export function stem(w: string): string {
  if (w.length > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("es") && /(ss|sh|ch|x)es$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  if (w.length > 4 && w.endsWith("er")) return w.slice(0, -2);
  return w;
}

export function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).filter((w) => !STOP.has(w) && w.length > 1).map(stem);
}

export interface Doc {
  id: string;
  terms: string[];
}

/** BM25 over a set of passages. Returns a scorer for queries. */
export function bm25(docs: Doc[], k1 = 1.4, b = 0.75) {
  const N = docs.length;
  const avg = docs.reduce((a, d) => a + d.terms.length, 0) / Math.max(1, N);
  const df = new Map<string, number>();
  const tf = docs.map((d) => {
    const m = new Map<string, number>();
    for (const t of d.terms) m.set(t, (m.get(t) ?? 0) + 1);
    for (const t of m.keys()) df.set(t, (df.get(t) ?? 0) + 1);
    return m;
  });
  const idf = (t: string) => Math.log(1 + (N - (df.get(t) ?? 0) + 0.5) / ((df.get(t) ?? 0) + 0.5));
  /** `weights` lets expanded terms count for less than the words actually asked. */
  return (query: string[], weights?: Map<string, number>) =>
    docs.map((d, i) => {
      let s = 0;
      for (const q of new Set(query)) {
        const f = tf[i]!.get(q) ?? 0;
        if (!f) continue;
        s += (weights?.get(q) ?? 1) * idf(q) * ((f * (k1 + 1)) / (f + k1 * (1 - b + (b * d.terms.length) / avg)));
      }
      return { id: d.id, score: s };
    });
}

/** How much of the query's meaning-bearing words a passage covers, 0–1. */
export function coverage(query: string[], passage: string[], related: (t: string) => string[] = () => []): number {
  const q = new Set(query);
  if (!q.size) return 0;
  const p = new Set(passage);
  let hit = 0;
  for (const t of q) if (p.has(t) || related(t).some((r) => p.has(r))) hit++;
  return hit / q.size;
}

/** Normalises for comparison: quotes, dashes, whitespace and case. */
export function normalise(s: string): string {
  return s
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[–—]/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}
