import { disagreements, figuresIn, type Figure } from "./conflicts";
import { bm25, coverage, sentences, tokens } from "./text";
import type { Engine, Source } from "./types";
import { verifyCitation } from "./verify";

export interface Passage {
  sourceId: string;
  sourceTitle: string;
  start: number;
  end: number;
  text: string;
  score: number;
  coverage: number;
  /** Mentions the question's most specific term (or a related one), not just its common words. */
  focus: boolean;
  /** Says something wasn't measured or asked ("We did not ask about electricity use"). */
  gap: boolean;
}

const GAP = /\b(?:did not|didn't|was not|wasn't|were not|not) (?:ask|asked|measure|measured|designed to measure|collect|collected|record|recorded|track|tracked|study|studied)\b|\bno data\b|\bevidence [a-z ]{0,30}is weak\b/i;

/**
 * A small, general list of words that ask about the same thing. Keyword
 * search alone misses that "how much cooler" is answered by "2.1°C lower".
 * A model doesn't need this; the demo does. Terms are stems (see text.ts).
 */
const RELATED: string[][] = [
  ["cool", "temperature", "warm", "hot", "heat", "low"],
  ["cost", "price", "spend", "budget", "afford", "fund"],
  ["reduce", "few", "low", "drop", "fall", "cut", "decline"],
  ["illness", "health", "sick", "hospital", "disease", "medical"],
  ["people", "resident", "household", "family", "tenant"],
  ["home", "house", "household", "dwell"],
  ["electricity", "power", "energy", "bill", "air", "conditioning"],
  ["benefit", "big", "bigg", "advantage", "gain", "help", "worst", "priority"],
];
const relatedTo = (t: string) => [...new Set(RELATED.filter((g) => g.includes(t)).flat())].filter((x) => x !== t);
const QUANTITY = /\b(how (much|many|far|long|big)|cost|price|percentage|what share|what proportion)\b/i;

/** Ranks every sentence in every source against the question. */
export function retrieve(question: string, sources: Source[]): Passage[] {
  const all = sources.flatMap((s) => sentences(s.text).map((sp) => ({ sourceId: s.id, sourceTitle: s.title, ...sp })));
  const q = tokens(question);
  if (!q.length || !all.length) return [];
  const weights = new Map<string, number>(q.map((t) => [t, 1]));
  for (const t of q) for (const r of relatedTo(t)) if (!weights.has(r)) weights.set(r, 0.45);
  const terms = all.map((p) => tokens(p.text));
  const scores = bm25(all.map((_, i) => ({ id: String(i), terms: terms[i]! })))([...weights.keys()], weights);
  // The question's most specific words: those that appear in the fewest sentences (but do appear).
  const df = (t: string) => terms.filter((ts) => ts.includes(t)).length;
  const present = [...new Set(q)].map((t) => [t, df(t)] as const).filter(([, n]) => n > 0);
  const minDf = Math.min(...present.map(([, n]) => n));
  // Rare words count directly; only the very rarest also bring their related words, so
  // "heat" doesn't drag in every sentence that mentions a cool roof.
  const focusTerms = [...present.filter(([, n]) => n <= Math.max(minDf, 3)).map(([t]) => t), ...present.filter(([, n]) => n === minDf).flatMap(([t]) => relatedTo(t))];
  // A question asking "how much" is best answered by a sentence with a number in it.
  const wantsNumber = QUANTITY.test(question);
  return all
    .map((p, i) => ({
      sourceId: p.sourceId,
      sourceTitle: p.sourceTitle,
      start: p.start,
      end: p.end,
      text: p.text,
      score: scores[i]!.score * (wantsNumber && /\d/.test(p.text) ? 1.5 : 1),
      coverage: coverage(q, terms[i]!, relatedTo),
      focus: !focusTerms.length || focusTerms.some((t) => terms[i]!.includes(t)),
      gap: GAP.test(p.text),
    }))
    .filter((p) => p.score > 0)
    .sort((a, b) => b.score - a.score);
}

/**
 * Picks passages for an answer: relevant enough, not near-duplicates, and
 * not all from one source (at most two from any one), so the answer reflects
 * the range of sources rather than whichever is longest.
 */
export function select(passages: Passage[], max = 5): Passage[] {
  if (!passages.length) return [];
  const top = passages[0]!.score;
  const pool = passages.filter((p) => p.focus && p.score >= top * 0.35 && p.coverage >= 0.25);
  const chosen: Passage[] = [];
  const perSource = new Map<string, number>();
  for (const p of pool) {
    if (chosen.length >= max) break;
    if ((perSource.get(p.sourceId) ?? 0) >= 2) continue;
    const t = new Set(tokens(p.text));
    const dup = chosen.some((c) => {
      const u = new Set(tokens(c.text));
      const inter = [...t].filter((x) => u.has(x)).length;
      return inter / Math.min(t.size, u.size) > 0.7;
    });
    if (dup) continue;
    chosen.push(p);
    perSource.set(p.sourceId, (perSource.get(p.sourceId) ?? 0) + 1);
  }
  return chosen;
}

/** True when nothing in the sources is close enough to the question to answer it honestly. */
export function notCovered(passages: Passage[]): boolean {
  return !passages.some((p) => p.focus && p.coverage >= 0.34 && p.score >= 1.2);
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal.aborted) return reject(new DOMException("Aborted", "AbortError"));
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new DOMException("Aborted", "AbortError"))), { once: true });
  });

/**
 * Demo mode, for running without an API key. It doesn't write: it finds the
 * sentences in your sources that answer the question and quotes them,
 * each with its citation, then lists any figures the sources disagree on.
 * It streams word by word so the interface behaves as it does with a model.
 */
export const demoEngine: Engine = {
  mode: "demo",
  async *answer(question, sources, signal) {
    yield { type: "step", label: `Reading ${sources.length} source${sources.length === 1 ? "" : "s"}` };
    await sleep(350, signal);
    const ranked = retrieve(question, sources);
    yield { type: "step", label: "Finding the passages that answer this" };
    await sleep(450, signal);

    if (notCovered(ranked)) {
      yield { type: "block", kind: "prose" };
      for (const w of words("Your sources don't seem to cover this. I'd rather say so than guess. Try rephrasing, or add a source that addresses it.")) {
        yield { type: "text", text: w };
        await sleep(18, signal);
      }
      return;
    }

    const chosen = select(ranked);
    const bySource = new Set(chosen.map((c) => c.sourceId));
    const gaps = chosen.filter((c) => c.gap).length;
    const says = bySource.size === 1 ? "one of your sources says" : `${bySource.size} of your sources say`;
    const lead =
      gaps === chosen.length
        ? `Your sources don't answer this directly. Here's where ${bySource.size === 1 ? "one says" : "they say"} it wasn't looked at:`
        : gaps
          ? `Your sources say this wasn't measured directly. Here's what ${says}:`
          : `Here's what ${says}:`;
    yield { type: "step", label: "Quoting the relevant passages" };
    yield { type: "block", kind: "prose" };
    for (const w of words(lead)) {
      yield { type: "text", text: w };
      await sleep(18, signal);
    }
    const byId = new Map(sources.map((s) => [s.id, s]));
    const order = new Map(sources.map((s, i) => [s.id, i]));
    // In source order (A, B, C...), then in reading order within a source. Statements that something wasn't measured go first.
    for (const p of chosen.sort((a, b) => Number(b.gap) - Number(a.gap) || order.get(a.sourceId)! - order.get(b.sourceId)! || a.start - b.start)) {
      yield { type: "block", kind: "finding" };
      for (const w of words(p.text)) {
        yield { type: "text", text: w };
        await sleep(14, signal);
      }
      yield { type: "citation", citation: verifyCitation({ sourceId: p.sourceId, sourceTitle: p.sourceTitle, start: p.start, end: p.end, quote: p.text }, byId.get(p.sourceId)!.text) };
    }

    yield { type: "step", label: "Checking whether the sources agree" };
    await sleep(250, signal);
    // Look at a wider set than was quoted, so a disagreement isn't hidden by the selection.
    const wider = ranked.filter((p) => p.focus && p.coverage >= 0.25).slice(0, 14);
    const figs: Figure[] = wider.flatMap((p) => figuresIn(p.text, { sourceId: p.sourceId, sourceTitle: p.sourceTitle, start: p.start, end: p.end }));
    const d = disagreements(figs);
    if (d.length) yield { type: "disagreements", items: d };
  },
};

/** Splits text into word-sized chunks that rejoin exactly. */
export function words(text: string): string[] {
  return text.match(/\S+\s*/g) ?? [];
}
