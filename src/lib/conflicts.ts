/**
 * Spots when sources give different numbers for the same thing: "2.1°C
 * cooler" in one report, "up to 5°C" in a newspaper. A research assistant
 * that quietly picks one number is worse than useless, so disagreements are
 * shown side by side.
 *
 * It works on measurements with units: temperatures, and money per unit
 * (₹ per roof). Totals aren't compared, because they depend on scope. Two
 * figures are "about the same thing" when they share a unit and a
 * qualifier ("per roof"). That's a heuristic, and the interface says
 * "these may disagree", not "these are wrong".
 */

export interface Figure {
  value: number;
  unit: string; // e.g. "°C", "₹ per roof", "₹ crore", "%"
  text: string; // the matched words, e.g. "₹1,850 per roof"
  sourceId: string;
  sourceTitle: string;
  start: number; // offset of the sentence in the source
  end: number;
  sentence: string;
}

const NUM = String.raw`(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)`;

const PATTERNS: Array<{ re: RegExp; unit: (m: RegExpExecArray) => string; value: (m: RegExpExecArray) => number }> = [
  // Temperatures: "2.1°C", "1 to 2°C" (the larger figure is what's compared)
  { re: new RegExp(String.raw`(?:${NUM}\s*(?:to|-|–)\s*)?${NUM}\s*°\s*C`, "g"), unit: () => "°C", value: (m) => num(m[2]!) },
  // Money: "₹2,400 a roof", "₹1,850 per roof", "₹1.29 crore", "₹22.2 lakh"
  {
    re: new RegExp(String.raw`₹\s?${NUM}(?:\s*(crore|lakh))?(?:\s*(?:per|a|each)\s+([a-z]+))?`, "gi"),
    unit: (m) => `₹${m[2] ? ` ${m[2].toLowerCase()}` : ""}${m[3] ? ` per ${singular(m[3].toLowerCase())}` : ""}`,
    value: (m) => num(m[1]!),
  },
];

const num = (s: string) => Number(s.replace(/,/g, ""));
const singular = (w: string) => (w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w);

export function figuresIn(sentence: string, at: { sourceId: string; sourceTitle: string; start: number; end: number }): Figure[] {
  const out: Figure[] = [];
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = p.re.exec(sentence))) {
      const unit = p.unit(m);
      // Only per-unit money is comparable. A bare "₹500" is ambiguous, and totals
      // ("₹4.8 crore" for 20,000 homes vs "₹1.29 crore" for 6,000) differ because
      // the scope differs, not because the sources disagree.
      if (unit.startsWith("₹") && !unit.includes(" per ")) continue;
      out.push({ value: p.value(m), unit, text: m[0].trim(), sentence, ...at });
    }
  }
  return out;
}

/** A reader-facing name for a unit: "°C" is about temperature, "₹ per roof" is the cost per roof. */
export function unitLabel(unit: string): string {
  if (unit === "°C") return "Temperature";
  const per = unit.match(/^₹(?: (crore|lakh))? per (.+)$/);
  return per ? `Cost per ${per[2]}${per[1] ? ` (₹ ${per[1]})` : ""}` : unit;
}

export interface Disagreement {
  unit: string;
  figures: Figure[];
  low: number;
  high: number;
}

/**
 * Groups figures by unit and reports units where sources differ by more than
 * 20%. A source often gives several figures in one unit for different things
 * (₹2,150 to build a roof, ₹900 to recoat it), so for each source the figure
 * closest to the other sources' figures is the one compared. That's the most
 * charitable pairing: if even that differs by more than the tolerance, the
 * sources really do give different answers.
 */
export function disagreements(figures: Figure[], tolerance = 0.2): Disagreement[] {
  const byUnit = new Map<string, Figure[]>();
  for (const f of figures) byUnit.set(f.unit, [...(byUnit.get(f.unit) ?? []), f]);
  const out: Disagreement[] = [];
  for (const [unit, list] of byUnit) {
    const ids = [...new Set(list.map((f) => f.sourceId))];
    if (ids.length < 2) continue;
    const shown = ids.map((id) => {
      const mine = list.filter((f) => f.sourceId === id);
      const others = median(list.filter((f) => f.sourceId !== id).map((f) => f.value));
      return mine.reduce((best, f) => (Math.abs(Math.log(f.value / others)) < Math.abs(Math.log(best.value / others)) ? f : best));
    });
    const values = shown.map((f) => f.value);
    const low = Math.min(...values);
    const high = Math.max(...values);
    if (low <= 0 || high / low - 1 <= tolerance) continue;
    out.push({ unit, figures: shown.sort((a, b) => a.value - b.value), low, high });
  }
  return out;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}
