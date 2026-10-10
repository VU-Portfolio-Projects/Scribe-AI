import { describe, expect, it } from "vitest";
import { normalise, sentences, tokens } from "../src/lib/text";
import { findNormalised, verifyCitation } from "../src/lib/verify";
import { SAMPLE_SOURCES } from "../src/lib/samples";

describe("sentences", () => {
  it("keeps exact offsets into the original text", () => {
    for (const s of SAMPLE_SOURCES) {
      for (const sp of sentences(s.text)) expect(s.text.slice(sp.start, sp.end)).toBe(sp.text);
    }
  });

  it("doesn't split decimals, abbreviations or rupee amounts", () => {
    const t = "Rooms were 2.1°C cooler. Dr. Rao said so. It cost ₹1.29 crore in all.";
    expect(sentences(t).map((s) => s.text)).toEqual(["Rooms were 2.1°C cooler.", "Dr. Rao said so.", "It cost ₹1.29 crore in all."]);
  });

  it("keeps a closing quote with its sentence and splits on paragraph breaks", () => {
    const t = '"My children can sleep again," she said. "It works."\n\nA new paragraph without a full stop';
    expect(sentences(t).map((s) => s.text)).toEqual(['"My children can sleep again," she said.', '"It works."', "A new paragraph without a full stop"]);
  });
});

describe("tokens", () => {
  it("drops stopwords and stems plurals so roofs finds roof", () => {
    expect(tokens("What does each of the roofs cost?")).toEqual(["roof", "cost"]);
  });
});

describe("verifyCitation", () => {
  const text = SAMPLE_SOURCES[0]!.text;
  const quote = "indoor temperature at 3 pm was on average 2.1°C lower in coated homes than in uncoated ones.";
  const at = text.indexOf(quote);

  it("verifies a quote that is where it says it is", () => {
    const c = verifyCitation({ sourceId: "a", sourceTitle: "A", start: at, end: at + quote.length, quote }, text);
    expect(c.verified).toBe(true);
    expect(c.correctedStart).toBeUndefined();
  });

  it("repairs a citation whose offsets are wrong but whose quote is in the source", () => {
    const c = verifyCitation({ sourceId: "a", sourceTitle: "A", start: 0, end: 40, quote }, text);
    expect(c.verified).toBe(true);
    expect(c.start).toBe(at);
    expect(text.slice(c.start, c.end)).toBe(quote);
  });

  it("tolerates whitespace, curly quotes and case differences", () => {
    const loose = "Indoor   temperature at 3 pm was on average 2.1°C LOWER";
    const found = findNormalised(text, loose)!;
    expect(normalise(text.slice(found.start, found.end))).toBe(normalise(loose));
  });

  it("marks a quote that isn't in the source as unverified", () => {
    const c = verifyCitation({ sourceId: "a", sourceTitle: "A", start: at, end: at + 40, quote: "indoor temperature fell by 7°C in every home" }, text);
    expect(c.verified).toBe(false);
  });
});
