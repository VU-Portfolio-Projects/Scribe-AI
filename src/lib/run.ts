import type { Answer, Engine, Source, StreamEvent } from "./types";

/**
 * Runs an engine and builds the Answer from its events, passing each event
 * on as it arrives (to the browser, over SSE). Whatever happens (finished,
 * stopped by the reader, failed part way) the result is a well-formed
 * Answer with an honest status, so nothing half-written is shown as complete.
 */
export async function runAnswer(
  engine: Engine,
  base: { id: string; projectId: string; question: string; createdAt: string },
  sources: Source[],
  signal: AbortSignal,
  emit: (e: StreamEvent) => void,
): Promise<Answer> {
  const answer: Answer = { ...base, mode: engine.mode, status: "complete", blocks: [], disagreements: [] };
  try {
    for await (const e of engine.answer(base.question, sources, signal)) {
      if (signal.aborted) break;
      apply(answer, e);
      emit(e);
    }
    if (signal.aborted) answer.status = "stopped";
  } catch (err) {
    if (signal.aborted || (err instanceof Error && err.name === "AbortError")) answer.status = "stopped";
    else {
      answer.status = "error";
      answer.error = friendlyError(err);
    }
  }
  // Trim whitespace left at block edges by word-by-word streaming, and drop empty blocks.
  answer.blocks = answer.blocks.map((b) => ({ ...b, text: b.text.trim() })).filter((b) => b.text || b.citations.length);
  if (answer.status === "complete" && !answer.blocks.some((b) => b.citations.length)) answer.status = "no_answer";
  return answer;
}

/** Applies one streamed event to an answer. Used on the server and, identically, in the browser. */
export function apply(a: Pick<Answer, "blocks" | "disagreements">, e: StreamEvent): void {
  switch (e.type) {
    case "block":
      a.blocks.push({ text: "", citations: [], kind: e.kind });
      break;
    case "text":
      if (!a.blocks.length) a.blocks.push({ text: "", citations: [], kind: "prose" });
      a.blocks.at(-1)!.text += e.text;
      break;
    case "citation":
      if (!a.blocks.length) a.blocks.push({ text: "", citations: [], kind: "prose" });
      a.blocks.at(-1)!.citations.push(e.citation);
      break;
    case "disagreements":
      a.disagreements = e.items;
      break;
  }
}

export function friendlyError(err: unknown): string {
  if (typeof err === "object" && err && "refusal" in err) return "Claude declined to answer this question. Try rephrasing it.";
  const status = typeof err === "object" && err && "status" in err ? Number((err as { status: unknown }).status) : 0;
  if (status === 401) return "The Anthropic API key was rejected. Check ANTHROPIC_API_KEY.";
  if (status === 429) return "Claude is rate limited right now. Wait a moment and ask again.";
  if (status === 529 || status === 503) return "Claude is overloaded right now. Try again in a minute.";
  if (status === 400) return "Claude couldn't process these sources. They may be too long together.";
  return "Something went wrong while answering. Your sources are fine; try asking again.";
}
