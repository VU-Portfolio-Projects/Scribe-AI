import { unitLabel } from "./conflicts";
import type { Answer, Source } from "./types";

/**
 * Builds the report as Markdown: each pinned question becomes a section,
 * citations become numbered footnotes quoting the source, and anything the
 * sources disagree on is listed under the answer so it isn't lost in export.
 */
export function reportMarkdown(title: string, answers: Answer[], sources: Source[], now = new Date()): string {
  const out: string[] = [`# ${title}`, "", `_Research notes compiled with Scribe AI on ${now.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}. Every claim below is footnoted to a quoted passage of a source._`, ""];
  const notes: string[] = [];
  const noteFor = new Map<string, number>();
  const live = new Set(sources.map((s) => s.id));

  for (const a of answers) {
    out.push(`## ${a.question}`, "");
    for (const b of a.blocks) {
      const marks = b.citations.map((c) => {
        const key = `${c.sourceId}:${c.start}:${c.end}`;
        let n = noteFor.get(key);
        if (!n) {
          n = notes.length + 1;
          noteFor.set(key, n);
          const flag = c.verified === false ? " (not verified against the source)" : !live.has(c.sourceId) ? " (source since removed)" : "";
          notes.push(`[^${n}]: ${c.sourceTitle}: "${oneLine(c.quote)}"${flag}`);
        }
        return `[^${n}]`;
      });
      const text = oneLine(b.text);
      out.push(b.kind === "finding" ? `> ${text}${marks.join("")}` : `${text}${marks.join("")}`, "");
    }
    if (a.disagreements.length) {
      out.push("**The sources may disagree:**", "");
      for (const d of a.disagreements) {
        out.push(`- ${unitLabel(d.unit)}: ${d.figures.map((f) => `${f.text} (${f.sourceTitle})`).join("; ")}`);
      }
      out.push("");
    }
  }
  if (!answers.length) out.push("_Nothing pinned yet._", "");
  if (notes.length) out.push("---", "", ...notes, "");
  const used = sources.filter((s) => [...noteFor.keys()].some((k) => k.startsWith(`${s.id}:`)));
  if (used.length) {
    out.push("## Sources", "");
    for (const s of used) out.push(`- **${s.title}**${[s.kind, s.author, s.date].filter(Boolean).length ? `, ${[s.kind, s.author, s.date].filter(Boolean).join(", ")}` : ""}${s.url ? ` <${s.url}>` : ""}`);
    out.push("");
  }
  return out.join("\n");
}

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
