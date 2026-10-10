import { z } from "zod";
import { db, getProject, listSources, newId, saveAnswer } from "@/lib/store";
import { pickEngine } from "@/lib/engine";
import { runAnswer } from "@/lib/run";
import { fail } from "@/lib/http";
import { StoreError } from "@/lib/store";
import type { StreamEvent } from "@/lib/types";

export const dynamic = "force-dynamic";

const Ask = z.object({ projectId: z.string().min(1), question: z.string().trim().min(3, "Ask a question.").max(500, "Keep the question under 500 characters.") });

/**
 * Streams an answer as server-sent events. If the reader presses Stop (or
 * closes the tab) the request is aborted, the engine stops, and what was
 * written so far is saved marked "stopped".
 */
export async function POST(req: Request) {
  let input: z.infer<typeof Ask>;
  try {
    const parsed = Ask.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new StoreError(400, "invalid_question", parsed.error.issues[0]?.message ?? "Invalid question.");
    input = parsed.data;
    getProject(db(), input.projectId);
  } catch (e) {
    return fail(e);
  }
  const sources = listSources(db(), input.projectId);
  if (!sources.length) return fail(new StoreError(409, "no_sources", "Add a source first. Scribe only answers from your sources."));

  const enc = new TextEncoder();
  const engine = pickEngine();
  const stream = new ReadableStream({
    async start(controller) {
      let open = true;
      const send = (e: StreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
        } catch {
          open = false;
        }
      };
      const id = newId();
      send({ type: "start", id, mode: engine.mode });
      const answer = await runAnswer(engine, { id, projectId: input.projectId, question: input.question, createdAt: new Date().toISOString() }, sources, req.signal, send);
      const stored = saveAnswer(db(), answer);
      if (answer.status === "error") send({ type: "error", message: answer.error ?? "Something went wrong." });
      send({ type: "done", answer: stored });
      if (open) controller.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
