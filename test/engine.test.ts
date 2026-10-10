import { describe, expect, it } from "vitest";
import { demoEngine, notCovered, retrieve, select } from "../src/lib/demo-engine";
import { runAnswer, apply } from "../src/lib/run";
import { SAMPLE_PROJECT, SAMPLE_SOURCES } from "../src/lib/samples";
import type { Engine, Source, StreamEvent } from "../src/lib/types";

const sources: Source[] = SAMPLE_SOURCES.map((s, i) => ({ ...s, id: `s${i}`, projectId: "p", url: null, addedAt: "" }));
const base = (question: string) => ({ id: "a1", projectId: "p", question, createdAt: "2026-01-01T00:00:00Z" });

async function ask(question: string, signal = new AbortController().signal) {
  const events: StreamEvent[] = [];
  const answer = await runAnswer(demoEngine, base(question), sources, signal, (e) => events.push(e));
  return { answer, events };
}

describe("demo engine", () => {
  it("answers the cost question by quoting each source, all citations verified", async () => {
    const { answer } = await ask("What does each roof cost?");
    expect(answer.status).toBe("complete");
    const cites = answer.blocks.flatMap((b) => b.citations);
    expect(cites.length).toBeGreaterThanOrEqual(3);
    expect(cites.every((c) => c.verified)).toBe(true);
    // Every finding is the cited text, exactly.
    for (const b of answer.blocks.filter((x) => x.kind === "finding")) {
      const c = b.citations[0]!;
      expect(sources.find((s) => s.id === c.sourceId)!.text.slice(c.start, c.end)).toBe(b.text);
    }
    expect(answer.disagreements.map((d) => d.unit)).toContain("₹ per roof");
  });

  it("surfaces the disagreement about how much cooler homes got", async () => {
    const { answer } = await ask("How much did the pilot cool people's homes?");
    const temp = answer.disagreements.find((d) => d.unit === "°C");
    expect(temp).toBeDefined();
    expect(temp!.high).toBe(5);
  });

  it("says a question wasn't looked at, quoting where a source says so, instead of padding with loosely related passages", async () => {
    const { answer } = await ask("How much did electricity bills fall for coated homes?");
    expect(answer.blocks[0]!.text).toMatch(/don't answer this directly/);
    const findings = answer.blocks.filter((b) => b.kind === "finding");
    expect(findings).toHaveLength(1);
    expect(findings[0]!.text).toMatch(/^We did not ask about electricity use/);
    expect(answer.disagreements).toEqual([]);
  });

  it("refuses questions with nothing to do with the sources", async () => {
    const { answer } = await ask("What is the capital of Peru?");
    expect(answer.status).toBe("no_answer");
    expect(answer.blocks[0]!.text).toMatch(/don't seem to cover this/);
  });

  it("leads with the gap when the evidence is indirect", async () => {
    const { answer } = await ask("Did the pilot reduce heat-related illness?");
    expect(answer.blocks[0]!.text).toMatch(/wasn't measured directly/);
    expect(answer.blocks.some((b) => /fewer heat-related visits/.test(b.text))).toBe(true);
    // Nothing that merely mentions the pilot.
    expect(answer.blocks.some((b) => /^This note sets out/.test(b.text))).toBe(false);
    // Statements that it wasn't measured come first.
    expect(answer.blocks[1]!.text).toMatch(/not (designed to )?measure/);
  });

  it("stops when aborted and keeps what was written as a stopped answer", async () => {
    const ctl = new AbortController();
    const events: StreamEvent[] = [];
    const answer = await runAnswer(demoEngine, base("What does each roof cost?"), sources, ctl.signal, (e) => {
      events.push(e);
      if (events.filter((x) => x.type === "text").length === 5) ctl.abort();
    });
    expect(answer.status).toBe("stopped");
    expect(answer.blocks.length).toBeGreaterThan(0);
    expect(events.some((e) => e.type === "disagreements")).toBe(false);
  });
});

describe("every suggested question", () => {
  it.each(SAMPLE_PROJECT.questions)("%s: quotes are the source text, character for character", async (q) => {
    const { answer } = await ask(q);
    expect(answer.status).toBe("complete");
    for (const b of answer.blocks.filter((x) => x.kind === "finding")) {
      const c = b.citations[0]!;
      expect(c.verified).toBe(true);
      expect(sources.find((s) => s.id === c.sourceId)!.text.slice(c.start, c.end)).toBe(b.text);
    }
  });
});

describe("passage selection", () => {
  it("takes at most two passages from any one source", () => {
    const chosen = select(retrieve("Who benefits most from cool roofs?", sources));
    const counts = new Map<string, number>();
    for (const c of chosen) counts.set(c.sourceId, (counts.get(c.sourceId) ?? 0) + 1);
    expect(Math.max(...counts.values())).toBeLessThanOrEqual(2);
    expect(chosen.length).toBeLessThanOrEqual(5);
  });

  it("treats an empty question as not covered", () => {
    expect(notCovered(retrieve("the of and", sources))).toBe(true);
  });
});

describe("runAnswer", () => {
  it("reports engine failures as an error answer with a readable message", async () => {
    const failing: Engine = {
      mode: "claude",
      async *answer() {
        yield { type: "block", kind: "prose" };
        yield { type: "text", text: "Partial " };
        throw Object.assign(new Error("rate"), { status: 429 });
      },
    };
    const a = await runAnswer(failing, base("q?"), sources, new AbortController().signal, () => {});
    expect(a.status).toBe("error");
    expect(a.error).toMatch(/rate limited/);
    expect(a.blocks[0]!.text).toBe("Partial");
  });

  it("apply() builds the same blocks in the browser as on the server", () => {
    const a = { blocks: [], disagreements: [] };
    apply(a, { type: "text", text: "orphan text" });
    apply(a, { type: "block", kind: "finding" });
    apply(a, { type: "text", text: "quoted" });
    expect(a.blocks).toEqual([
      { text: "orphan text", citations: [], kind: "prose" },
      { text: "quoted", citations: [], kind: "finding" },
    ]);
  });
});
