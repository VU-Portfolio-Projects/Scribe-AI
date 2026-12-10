import { after } from "next/server";
import { z } from "zod";
import { StoreError, assertCanAnswer, listSources, newId, saveAnswer } from "@/lib/store";
import { pickEngine } from "@/lib/engine";
import { streamAnswer } from "@/lib/ask-stream";
import { fail } from "@/lib/http";
import { LIMITS, claudeMaxChars, hitAll } from "@/lib/limits";
import { context } from "@/lib/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
// Claude answers take a few seconds to a minute; the demo engine a few seconds.
export const maxDuration = 90;

const Ask = z.object({ projectId: z.string().min(1).max(40), question: z.string().trim().min(3, "Ask a question.").max(500, "Keep the question under 500 characters.") });

/**
 * Streams an answer as server-sent events. If the reader presses Stop (or
 * closes the tab) the request is aborted, the engine stops, and what was
 * written so far is saved marked "stopped".
 *
 * On Vercel the abort arrives as `req.signal` (the route has
 * `supportsCancellation` in vercel.json) and as the response stream being
 * cancelled; either one stops the engine. The save runs inside `after()`, so
 * the function stays alive to store the partial answer after the client has gone.
 */
export async function POST(req: Request) {
  let input: z.infer<typeof Ask>;
  try {
    const parsed = Ask.safeParse(await req.json().catch(() => null));
    if (!parsed.success) throw new StoreError(400, "invalid_question", parsed.error.issues[0]?.message ?? "Invalid question.");
    input = parsed.data;
  } catch (e) {
    return fail(e);
  }

  const engine = pickEngine();
  let c, sources;
  try {
    c = await context();
    await assertCanAnswer(c.d, c.ws, input.projectId);
    sources = await listSources(c.d, c.ws, input.projectId);
    if (!sources.length) throw new StoreError(409, "no_sources", "Add a source first. Scribe only answers from your sources.");
    if (engine.mode === "claude") {
      const chars = sources.reduce((n, s) => n + s.text.length, 0);
      if (chars > claudeMaxChars())
        throw new StoreError(413, "too_much_text", `These sources are ${chars.toLocaleString("en")} characters together; the demo sends at most ${claudeMaxChars().toLocaleString("en")} to Claude per question. Remove a source or two and ask again.`);
      await hitAll(c.d, [
        [`ask-claude:${c.ws}`, LIMITS.askClaudePerWorkspace()],
        [`ask-claude-ip:${c.ip}`, LIMITS.askClaudePerIp()],
        ["ask-claude:all", LIMITS.askClaudePerDay()],
      ]);
    } else {
      await hitAll(c.d, [
        [`ask-demo:${c.ws}`, LIMITS.askDemoPerWorkspace()],
        [`ask-demo-ip:${c.ip}`, LIMITS.askDemoPerIp()],
      ]);
    }
  } catch (e) {
    return fail(e);
  }

  const { d } = c;
  const { body, work } = streamAnswer({ engine, base: { id: newId(), projectId: input.projectId, question: input.question, createdAt: new Date().toISOString() }, sources, signal: req.signal, save: (a) => saveAnswer(d, a) });
  after(() => work);

  return new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8", "cache-control": "no-cache, no-transform", "x-accel-buffering": "no" } });
}
