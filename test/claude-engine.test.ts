import { describe, expect, it } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { claudeEngine } from "../src/lib/claude-engine";
import { runAnswer } from "../src/lib/run";
import { SAMPLE_SOURCES } from "../src/lib/samples";
import type { Source } from "../src/lib/types";

const sources: Source[] = SAMPLE_SOURCES.map((s, i) => ({ ...s, id: `s${i}`, projectId: "p", url: null, addedAt: "" }));

/** A stand-in for the Messages API that replays a scripted stream and records the request. */
function fakeClient(events: unknown[]) {
  const calls: unknown[] = [];
  const client = {
    messages: {
      stream(params: unknown) {
        calls.push(params);
        return (async function* () {
          for (const e of events) yield e;
        })();
      },
    },
  } as unknown as Pick<Anthropic, "messages">;
  return { client, calls };
}

const cite = (doc: number, quote: string, start?: number) => {
  const s = sources[doc]!.text.indexOf(quote);
  const at = start ?? s;
  return { type: "content_block_delta", index: 0, delta: { type: "citations_delta", citation: { type: "char_location", cited_text: quote, document_index: doc, document_title: sources[doc]!.title, start_char_index: at, end_char_index: at + quote.length } } };
};
const text = (t: string) => ({ type: "content_block_delta", index: 0, delta: { type: "text_delta", text: t } });
const start = { type: "content_block_start", index: 0, content_block: { type: "text", text: "" } };

describe("Claude engine", () => {
  it("sends every source as a document with citations on", async () => {
    const { client, calls } = fakeClient([start, text("Your sources don't cover this.")]);
    await runAnswer(claudeEngine("k", client), { id: "a", projectId: "p", question: "q?", createdAt: "" }, sources, new AbortController().signal, () => {});
    const req = calls[0] as { messages: Array<{ content: Array<{ type: string; citations?: { enabled: boolean }; title?: string }> }> };
    const docs = req.messages[0]!.content.filter((c) => c.type === "document");
    expect(docs).toHaveLength(4);
    expect(docs.every((d) => d.citations?.enabled)).toBe(true);
    expect(docs[0]!.title).toBe(sources[0]!.title);
  });

  it("checks every citation: correct ones pass, misplaced ones are repaired, invented ones are flagged", async () => {
    const real = "indoor temperature at 3 pm was on average 2.1°C lower in coated homes than in uncoated ones.";
    const misplaced = "He estimated the cost at ₹2,400 a roof";
    const { client } = fakeClient([
      start,
      text("Logged homes were 2.1°C cooler on average"),
      cite(0, real),
      { type: "content_block_start", index: 1, content_block: { type: "text", text: "" } },
      text(", while the newspaper quotes ₹2,400 a roof"),
      cite(2, misplaced, 5),
      { type: "content_block_start", index: 2, content_block: { type: "text", text: "" } },
      text(" and residents saved on bills"),
      cite(1, "Residents saved ₹300 a month on electricity."),
    ]);
    const a = await runAnswer(claudeEngine("k", client), { id: "a", projectId: "p", question: "q?", createdAt: "" }, sources, new AbortController().signal, () => {});
    const [c1, c2, c3] = a.blocks.flatMap((b) => b.citations);
    expect(c1).toMatchObject({ verified: true, sourceId: "s0" });
    expect(c1!.correctedStart).toBeUndefined();
    expect(c2).toMatchObject({ verified: true, sourceId: "s2" });
    expect(sources[2]!.text.slice(c2!.start, c2!.end)).toBe(misplaced);
    expect(c3!.verified).toBe(false);
    expect(a.status).toBe("complete");
  });

  it("compares figures in the cited sentences across sources", async () => {
    const { client } = fakeClient([start, text("Costs vary."), cite(0, "₹1,850 per roof"), cite(2, "₹2,400 a roof")]);
    const a = await runAnswer(claudeEngine("k", client), { id: "a", projectId: "p", question: "q?", createdAt: "" }, sources, new AbortController().signal, () => {});
    expect(a.disagreements.map((d) => d.unit)).toEqual(["₹ per roof"]);
  });
});
