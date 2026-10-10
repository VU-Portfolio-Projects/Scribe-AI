import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { randomBytes } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { z } from "zod";
import { SAMPLE_PROJECT, SAMPLE_SOURCES } from "./samples";
import type { Answer, Source } from "./types";

const sqlite = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
export type Db = DatabaseSync;

export class StoreError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface Project {
  id: string;
  title: string;
  brief: string;
  questions: string[];
  sample: boolean;
  createdAt: string;
}

export interface ProjectSummary extends Project {
  sourceCount: number;
  answerCount: number;
}

export interface StoredAnswer extends Answer {
  pinned: boolean;
}

export const MAX_SOURCE_CHARS = 60_000;
export const MAX_SOURCES = 12;

export const SourceInput = z.object({
  title: z.string().trim().min(1, "Give the source a title.").max(160),
  kind: z.string().trim().max(60).default("Document"),
  author: z.string().trim().max(120).default(""),
  date: z.string().trim().max(40).default(""),
  url: z.string().url().max(500).nullable().default(null),
  text: z
    .string()
    .transform((t) => t.replace(/\r\n?/g, "\n").trim())
    .pipe(z.string().min(80, "That's too short to be a source. Paste at least a paragraph.").max(MAX_SOURCE_CHARS, `Sources can be up to ${MAX_SOURCE_CHARS.toLocaleString("en")} characters.`)),
});

export const ProjectInput = z.object({
  title: z.string().trim().min(1, "Give the project a title.").max(140),
  brief: z.string().trim().max(600).default(""),
});

export function openDb(path: string): Db {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new sqlite.DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      brief TEXT NOT NULL,
      questions TEXT NOT NULL,
      sample INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      kind TEXT NOT NULL,
      author TEXT NOT NULL,
      date TEXT NOT NULL,
      url TEXT,
      text TEXT NOT NULL,
      added_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS answers (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      data TEXT NOT NULL,
      pinned INTEGER NOT NULL DEFAULT 0,
      pinned_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sources_project ON sources(project_id, added_at);
    CREATE INDEX IF NOT EXISTS answers_project ON answers(project_id, created_at);`);
  return db;
}

let shared: Db | null = null;
export const db = () => (shared ??= openDb(process.env.SCRIBE_DB ?? join(process.cwd(), "data", "scribe.db")));

export const newId = (n = 9) => randomBytes(n).toString("base64url");

const projectRow = (r: Record<string, unknown>): Project => ({
  id: String(r.id),
  title: String(r.title),
  brief: String(r.brief),
  questions: JSON.parse(String(r.questions)) as string[],
  sample: Number(r.sample) === 1,
  createdAt: String(r.created_at),
});

const sourceRow = (r: Record<string, unknown>): Source => ({
  id: String(r.id),
  projectId: String(r.project_id),
  title: String(r.title),
  kind: String(r.kind),
  author: String(r.author),
  date: String(r.date),
  url: r.url == null ? null : String(r.url),
  text: String(r.text),
  addedAt: String(r.added_at),
});

const answerRow = (r: Record<string, unknown>): StoredAnswer => ({ ...(JSON.parse(String(r.data)) as Answer), pinned: Number(r.pinned) === 1 });

/** Creates the sample project the first time there are no projects at all. */
export function ensureSample(d: Db, now = new Date()): void {
  const n = d.prepare("SELECT COUNT(*) AS n FROM projects").get() as { n: number };
  if (Number(n.n) > 0) return;
  createSampleProject(d, now);
}

export function createSampleProject(d: Db, now = new Date()): Project {
  const p = createProject(d, { title: SAMPLE_PROJECT.title, brief: SAMPLE_PROJECT.brief }, now, SAMPLE_PROJECT.questions, true);
  SAMPLE_SOURCES.forEach((s, i) => addSource(d, p.id, { ...s, url: null }, new Date(now.getTime() + i)));
  return p;
}

export function createProject(d: Db, input: unknown, now = new Date(), questions: string[] = [], sample = false): Project {
  const parsed = ProjectInput.safeParse(input);
  if (!parsed.success) throw new StoreError(400, "invalid_project", parsed.error.issues[0]?.message ?? "Invalid project.");
  const id = newId();
  d.prepare("INSERT INTO projects (id, title, brief, questions, sample, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, parsed.data.title, parsed.data.brief, JSON.stringify(questions), sample ? 1 : 0, now.toISOString());
  return getProject(d, id);
}

export function listProjects(d: Db): ProjectSummary[] {
  const rows = d
    .prepare(
      `SELECT p.*, (SELECT COUNT(*) FROM sources s WHERE s.project_id = p.id) AS source_count,
              (SELECT COUNT(*) FROM answers a WHERE a.project_id = p.id) AS answer_count
       FROM projects p ORDER BY p.created_at DESC`,
    )
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({ ...projectRow(r), sourceCount: Number(r.source_count), answerCount: Number(r.answer_count) }));
}

export function getProject(d: Db, id: string): Project {
  const r = d.prepare("SELECT * FROM projects WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!r) throw new StoreError(404, "project_not_found", "That project doesn't exist.");
  return projectRow(r);
}

export function deleteProject(d: Db, id: string): void {
  getProject(d, id);
  d.prepare("DELETE FROM projects WHERE id = ?").run(id);
}

export function listSources(d: Db, projectId: string): Source[] {
  return (d.prepare("SELECT * FROM sources WHERE project_id = ? ORDER BY added_at").all(projectId) as Array<Record<string, unknown>>).map(sourceRow);
}

export function addSource(d: Db, projectId: string, input: unknown, now = new Date()): Source {
  getProject(d, projectId);
  const parsed = SourceInput.safeParse(input);
  if (!parsed.success) throw new StoreError(400, "invalid_source", parsed.error.issues[0]?.message ?? "Invalid source.");
  const count = d.prepare("SELECT COUNT(*) AS n FROM sources WHERE project_id = ?").get(projectId) as { n: number };
  if (Number(count.n) >= MAX_SOURCES) throw new StoreError(409, "too_many_sources", `A project can hold up to ${MAX_SOURCES} sources. Remove one first.`);
  const s = parsed.data;
  const dupe = d.prepare("SELECT id FROM sources WHERE project_id = ? AND text = ?").get(projectId, s.text);
  if (dupe) throw new StoreError(409, "duplicate_source", "That source is already in this project.");
  const id = newId();
  d.prepare("INSERT INTO sources (id, project_id, title, kind, author, date, url, text, added_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)").run(id, projectId, s.title, s.kind || "Document", s.author, s.date, s.url, s.text, now.toISOString());
  return getSource(d, id);
}

export function getSource(d: Db, id: string): Source {
  const r = d.prepare("SELECT * FROM sources WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!r) throw new StoreError(404, "source_not_found", "That source doesn't exist.");
  return sourceRow(r);
}

/**
 * Removing a source doesn't rewrite old answers: their citations keep the
 * quote, so the answer still reads correctly, and the interface marks the
 * citation as pointing at a removed source.
 */
export function removeSource(d: Db, id: string): void {
  getSource(d, id);
  d.prepare("DELETE FROM sources WHERE id = ?").run(id);
}

export function saveAnswer(d: Db, a: Answer): StoredAnswer {
  d.prepare("INSERT INTO answers (id, project_id, data, pinned, created_at) VALUES (?, ?, ?, 0, ?)").run(a.id, a.projectId, JSON.stringify(a), a.createdAt);
  return { ...a, pinned: false };
}

export function listAnswers(d: Db, projectId: string): StoredAnswer[] {
  return (d.prepare("SELECT * FROM answers WHERE project_id = ? ORDER BY created_at").all(projectId) as Array<Record<string, unknown>>).map(answerRow);
}

export function setPinned(d: Db, id: string, pinned: boolean, now = new Date()): StoredAnswer {
  const r = d.prepare("SELECT * FROM answers WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!r) throw new StoreError(404, "answer_not_found", "That answer doesn't exist.");
  const a = answerRow(r);
  if (pinned && a.status !== "complete") throw new StoreError(409, "not_pinnable", "Only complete answers can go in the report.");
  d.prepare("UPDATE answers SET pinned = ?, pinned_at = ? WHERE id = ?").run(pinned ? 1 : 0, pinned ? now.toISOString() : null, id);
  return { ...a, pinned };
}

export function deleteAnswer(d: Db, id: string): void {
  d.prepare("DELETE FROM answers WHERE id = ?").run(id);
}

/** Pinned answers, in the order they were pinned: that's the report. */
export function reportAnswers(d: Db, projectId: string): StoredAnswer[] {
  return (d.prepare("SELECT * FROM answers WHERE project_id = ? AND pinned = 1 ORDER BY pinned_at").all(projectId) as Array<Record<string, unknown>>).map(answerRow);
}
