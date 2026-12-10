import { describe, expect, it } from "vitest";
import { streamAnswer } from "../src/lib/ask-stream";
import { demoEngine } from "../src/lib/demo-engine";
import { SAMPLE_SOURCES } from "../src/lib/samples";
import type { Answer, Source, StreamEvent } from "../src/lib/types";
import type { StoredAnswer } from "../src/lib/store";

const sources: Source[] = SAMPLE_SOURCES.map((s, i) => ({ ...s, id: `s${i}`, projectId: "p", url: null, addedAt: "" }));
const base = { id: "a1", projectId: "p", question: "What does each roof cost?", createdAt: "2026-01-01T00:00:00Z" };

function setup(signal = new AbortController().signal) {
  const saved: Answer[] = [];
  const out = streamAnswer({ engine: demoEngine, base, sources, signal, save: async (a) => (saved.push(a), { ...a, pinned: false } as StoredAnswer) });
  return { ...out, saved };
}

async function readUntil(body: ReadableStream<Uint8Array>, stopAt: (e: StreamEvent) => boolean) {
  const reader = body.pipeThrough(new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  const events: StreamEvent[] = [];
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return { events, reader };
    buf += value;
    let i: number;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const e = JSON.parse(buf.slice(6, i)) as StreamEvent;
      buf = buf.slice(i + 2);
      events.push(e);
      if (stopAt(e)) return { events, reader };
    }
  }
}

describe("answer streaming (server-sent events)", () => {
  it("streams start, steps, text and done, and saves the complete answer", async () => {
    const { body, work, saved } = setup();
    const { events } = await readUntil(body, () => false);
    expect(events[0]).toMatchObject({ type: "start", id: "a1", mode: "demo" });
    expect(events.at(-1)).toMatchObject({ type: "done" });
    await work;
    expect(saved[0]!.status).toBe("complete");
  });

  it("Stop (the request aborting) saves the partial answer as stopped", async () => {
    const ctl = new AbortController();
    const { body, work, saved } = setup(ctl.signal);
    await readUntil(body, (e) => e.type === "text");
    ctl.abort();
    const stored = await work;
    expect(stored?.status).toBe("stopped");
    expect(saved).toHaveLength(1);
    expect(saved[0]!.blocks.length).toBeGreaterThan(0);
  });

  it("a reader who goes away (stream cancelled, no abort signal) also stops and saves", async () => {
    const { body, work, saved } = setup();
    const { reader } = await readUntil(body, (e) => e.type === "text");
    await reader.cancel();
    const stored = await work;
    expect(stored?.status).toBe("stopped");
    expect(saved[0]!.status).toBe("stopped");
  });
});
