import type { Citation } from "./verify";
import type { Disagreement } from "./conflicts";

export interface Source {
  id: string;
  projectId: string;
  title: string;
  kind: string;
  author: string;
  date: string;
  url: string | null;
  text: string;
  addedAt: string;
}

export interface AnswerBlock {
  text: string;
  citations: Citation[];
  /** "finding" blocks are a quoted passage; "prose" is connecting text written by the model or the demo. */
  kind?: "prose" | "finding";
}

export type AnswerStatus = "complete" | "stopped" | "error" | "no_answer";

export interface Answer {
  id: string;
  projectId: string;
  question: string;
  mode: "demo" | "claude";
  status: AnswerStatus;
  blocks: AnswerBlock[];
  disagreements: Disagreement[];
  error?: string;
  createdAt: string;
}

/** What the server streams to the browser while an answer is being made. */
export type StreamEvent =
  | { type: "start"; id: string; mode: "demo" | "claude" }
  | { type: "step"; label: string }
  | { type: "block"; kind: "prose" | "finding" }
  | { type: "text"; text: string }
  | { type: "citation"; citation: Citation }
  | { type: "disagreements"; items: Disagreement[] }
  | { type: "done"; answer: Answer }
  | { type: "error"; message: string };

export interface Engine {
  mode: "demo" | "claude";
  answer(question: string, sources: Source[], signal: AbortSignal): AsyncGenerator<Exclude<StreamEvent, { type: "done" | "start" }>>;
}
