import { runAnswer } from "./run";
import type { Answer, Engine, Source, StreamEvent } from "./types";
import type { StoredAnswer } from "./store";

interface Options {
  engine: Engine;
  base: { id: string; projectId: string; question: string; createdAt: string };
  sources: Source[];
  /** The request's abort signal: fires when the reader presses Stop or leaves. */
  signal: AbortSignal;
  save: (a: Answer) => Promise<StoredAnswer>;
}

/**
 * Runs an engine and streams its events as server-sent events. The engine is
 * stopped by whichever comes first: the request's abort signal, the response
 * stream being cancelled, or a failed write to a reader who has gone. In every
 * case the answer so far is saved, marked "stopped". `work` settles once it is
 * saved; the route hands it to `after()` so the function outlives the response.
 */
export function streamAnswer({ engine, base, sources, signal, save }: Options): { body: ReadableStream<Uint8Array>; work: Promise<StoredAnswer | null> } {
  const stop = new AbortController();
  const onAbort = () => stop.abort();
  if (signal.aborted) stop.abort();
  else signal.addEventListener("abort", onAbort, { once: true });

  const enc = new TextEncoder();
  const state: { ctrl: ReadableStreamDefaultController<Uint8Array> | null } = { ctrl: null };
  let open = true;
  const send = (e: StreamEvent) => {
    if (!open || !state.ctrl) return;
    try {
      state.ctrl.enqueue(enc.encode(`data: ${JSON.stringify(e)}\n\n`));
    } catch {
      open = false;
      stop.abort();
    }
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      state.ctrl = controller;
    },
    cancel() {
      open = false;
      stop.abort();
    },
  });

  const work = (async () => {
    send({ type: "start", id: base.id, mode: engine.mode });
    const answer = await runAnswer(engine, base, sources, stop.signal, send);
    try {
      const stored = await save(answer);
      if (answer.status === "error") send({ type: "error", message: answer.error ?? "Something went wrong." });
      send({ type: "done", answer: stored });
      return stored;
    } catch (e) {
      console.error(e);
      send({ type: "error", message: "The answer couldn't be saved. Try asking again." });
      return null;
    } finally {
      signal.removeEventListener("abort", onAbort);
      if (open) {
        open = false;
        try {
          state.ctrl?.close();
        } catch {
          /* already closed */
        }
      }
    }
  })();
  return { body, work };
}
