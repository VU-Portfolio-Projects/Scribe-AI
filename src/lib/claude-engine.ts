import Anthropic from "@anthropic-ai/sdk";
import { disagreements, figuresIn } from "./conflicts";
import { sentences } from "./text";
import type { Engine, Source } from "./types";
import { verifyCitation } from "./verify";

/** Model for Claude mode. Read per request so it can be changed without a rebuild. */
export const model = () => process.env.SCRIBE_MODEL?.trim() || "claude-sonnet-5-5";

const SYSTEM = `You are Scribe, a research assistant. Answer the user's question using ONLY the documents provided.

Rules:
- Every factual claim must be supported by a citation to the documents. Do not use outside knowledge.
- If the documents don't answer the question, say "Your sources don't cover this." and briefly say what they do cover instead. Never guess.
- When documents give different figures or reach different conclusions, say so plainly and name which document says what. Don't average them or pick one silently.
- Distinguish what a document measured from what someone claimed (for example a newspaper quote).
- Be concise: a short answer first, then the supporting detail. Plain sentences, no headings.`;

/**
 * Claude mode: sources go to the API as documents with citations enabled, so
 * the model's citations are exact character ranges in the source text, not
 * free-form references. Each one is still checked against the source before
 * it's shown.
 */
export function claudeEngine(apiKey: string, client: Pick<Anthropic, "messages"> = new Anthropic({ apiKey })): Engine {
  return {
    mode: "claude",
    async *answer(question, sources, signal) {
      yield { type: "step", label: `Sending ${sources.length} source${sources.length === 1 ? "" : "s"} to Claude` };
      const stream = client.messages.stream(
        {
          model: model(),
          // A short answer with citations. Low effort keeps the public demo quick and cheap; thinking stays adaptive.
          max_tokens: 4096,
          output_config: { effort: "low" },
          system: SYSTEM,
          messages: [
            {
              role: "user",
              content: [
                ...sources.map((s) => ({
                  type: "document" as const,
                  source: { type: "text" as const, media_type: "text/plain" as const, data: s.text },
                  title: s.title,
                  context: [s.kind, s.author, s.date].filter(Boolean).join(", "),
                  citations: { enabled: true },
                })),
                { type: "text" as const, text: question },
              ],
            },
          ],
        },
        { signal },
      );
      yield { type: "step", label: "Writing the answer" };
      const cited: Array<{ source: Source; start: number; end: number }> = [];
      let stopReason: string | null = null;
      for await (const ev of stream) {
        if (ev.type === "content_block_start" && ev.content_block.type === "text") yield { type: "block", kind: "prose" };
        if (ev.type === "message_delta") stopReason = ev.delta.stop_reason ?? stopReason;
        if (ev.type !== "content_block_delta") continue;
        if (ev.delta.type === "text_delta") yield { type: "text", text: ev.delta.text };
        if (ev.delta.type === "citations_delta" && ev.delta.citation.type === "char_location") {
          const c = ev.delta.citation;
          const source = sources[c.document_index];
          if (!source) continue;
          const checked = verifyCitation({ sourceId: source.id, sourceTitle: source.title, start: c.start_char_index, end: c.end_char_index, quote: c.cited_text }, source.text);
          cited.push({ source, start: checked.start, end: checked.end });
          yield { type: "citation", citation: checked };
        }
      }
      if (stopReason === "refusal") throw Object.assign(new Error("refused"), { refusal: true });
      yield { type: "step", label: "Checking whether the sources agree" };
      // Figures in the sentences Claude cited, compared across sources.
      const figs = cited.flatMap(({ source, start, end }) =>
        sentences(source.text)
          .filter((s) => s.end > start && s.start < end)
          .flatMap((s) => figuresIn(s.text, { sourceId: source.id, sourceTitle: source.title, start: s.start, end: s.end })),
      );
      const d = disagreements(figs);
      if (d.length) yield { type: "disagreements", items: d };
    },
  };
}
