import { normalise } from "./text";

export interface Citation {
  sourceId: string;
  sourceTitle: string;
  start: number;
  end: number;
  quote: string;
  /** Set by verifyCitation: the quote really is at that place in the source. */
  verified?: boolean;
  /** When the quote is in the source but not at the stated position, where it actually is. */
  correctedStart?: number;
}

/**
 * Checks a citation against the source text: the quoted words must appear at
 * the stated position. If they're elsewhere in the source, the citation is
 * repaired to point there. If they're nowhere, it's marked unverified and
 * the interface says so. Nothing is trusted just because it came back from
 * the model.
 */
export function verifyCitation(c: Citation, sourceText: string): Citation {
  const quote = normalise(c.quote);
  if (!quote) return { ...c, verified: false };
  const at = normalise(sourceText.slice(c.start, c.end));
  if (at === quote || (at.includes(quote) && quote.length >= 12)) return { ...c, verified: true };
  // Search for the quote elsewhere (normalising whitespace on both sides).
  const idx = findNormalised(sourceText, c.quote);
  if (idx) return { ...c, verified: true, start: idx.start, end: idx.end, correctedStart: idx.start };
  return { ...c, verified: false };
}

/** Finds `needle` in `hay` ignoring differences in whitespace, quotes, dashes and case. Returns original offsets. */
export function findNormalised(hay: string, needle: string): { start: number; end: number } | null {
  const map: number[] = [];
  let flat = "";
  let lastSpace = false;
  for (let i = 0; i < hay.length; i++) {
    let ch = hay[i]!;
    if (/\s/.test(ch)) {
      if (lastSpace) continue;
      ch = " ";
      lastSpace = true;
    } else lastSpace = false;
    flat += normalise(ch) || " ";
    map.push(i);
  }
  const n = normalise(needle);
  const pos = flat.indexOf(n);
  if (pos < 0 || !n) return null;
  return { start: map[pos]!, end: map[pos + n.length - 1]! + 1 };
}
