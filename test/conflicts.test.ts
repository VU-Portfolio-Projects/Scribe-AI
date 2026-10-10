import { describe, expect, it } from "vitest";
import { disagreements, figuresIn, unitLabel } from "../src/lib/conflicts";
import { SAMPLE_SOURCES } from "../src/lib/samples";
import { sentences } from "../src/lib/text";

const at = (id: string) => ({ sourceId: id, sourceTitle: id, start: 0, end: 0 });

function allFigures() {
  return SAMPLE_SOURCES.flatMap((s, i) => sentences(s.text).flatMap((sp) => figuresIn(sp.text, { ...at(`s${i}`), start: sp.start, end: sp.end })));
}

describe("figuresIn", () => {
  it("reads temperatures, ranges and per-unit rupee costs", () => {
    expect(figuresIn("up to 4.5°C cooler, or 1 to 2°C at night", at("x")).map((f) => [f.value, f.unit])).toEqual([[4.5, "°C"], [2, "°C"]]);
    expect(figuresIn("₹2,400 a roof and ₹1,850 per roof", at("x")).map((f) => [f.value, f.unit])).toEqual([[2400, "₹ per roof"], [1850, "₹ per roof"]]);
    expect(figuresIn("₹1.5 lakh per ward", at("x"))[0]).toMatchObject({ value: 1.5, unit: "₹ lakh per ward" });
  });

  it("ignores bare rupee figures and totals, which depend on scope", () => {
    expect(figuresIn("It cost ₹500, or ₹1.29 crore for all 6,000 homes.", at("x"))).toEqual([]);
  });
});

describe("disagreements in the sample sources", () => {
  const d = disagreements(allFigures());

  it("flags the cooling claims even under the most charitable pairing (up to 5°C in the newspaper)", () => {
    const temp = d.find((x) => x.unit === "°C")!;
    // Field notes give 4.5°C (tin) and 1 to 2°C (concrete); the one closest to the others is compared.
    expect(temp.figures.map((f) => [f.sourceId, f.value])).toEqual([["s1", 2], ["s0", 2.6], ["s2", 5]]);
  });

  it("compares building costs with building costs, not with the ₹900 recoat", () => {
    const cost = d.find((x) => x.unit === "₹ per roof")!;
    expect(cost.figures.map((f) => f.value)).toEqual([1850, 2150, 2400]);
  });

  it("doesn't flag sources whose closest figures agree", () => {
    const f = [...figuresIn("₹900 per roof to recoat, ₹2,000 per roof to build", at("a")), ...figuresIn("₹2,100 per roof", at("b"))];
    expect(disagreements(f)).toEqual([]);
  });

  it("doesn't compare totals for different numbers of homes", () => {
    expect(d.find((x) => x.unit.includes("crore"))).toBeUndefined();
  });

  it("doesn't flag a figure only one source gives", () => {
    const f = [...figuresIn("₹900 per roof", at("a")), ...figuresIn("₹900 per roof", at("a"))];
    expect(disagreements(f)).toEqual([]);
  });

  it("doesn't flag figures within the tolerance", () => {
    const f = [...figuresIn("₹2,000 per roof", at("a")), ...figuresIn("₹2,200 per roof", at("b"))];
    expect(disagreements(f)).toEqual([]);
  });
});

describe("unitLabel", () => {
  it("names units for readers", () => {
    expect(unitLabel("°C")).toBe("Temperature");
    expect(unitLabel("₹ per roof")).toBe("Cost per roof");
    expect(unitLabel("₹ lakh per ward")).toBe("Cost per ward (₹ lakh)");
  });
});
