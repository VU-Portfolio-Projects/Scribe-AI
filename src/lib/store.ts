import { createHash, randomBytes } from "node:crypto";
import { and, asc, count, desc, eq, lt, sql } from "drizzle-orm";
import type { PgAsyncDatabase } from "drizzle-orm/pg-core";
import { z } from "zod";
import { answers, projects, sources, workspaces } from "../db/schema";
import { SAMPLE_PROJECT, SAMPLE_SOURCES } from "./samples";
import type { Answer, Source } from "./types";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Db = PgAsyncDatabase<any, any, any>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
type Q = Db | Tx;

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
/** Caps that keep one visitor's workspace from growing without bound in the public demo. */
export const MAX_PROJECTS = 20;
export const MAX_ANSWERS = 100;
/** Workspaces nobody has opened for this long are deleted by the daily cleanup. */
export const WORKSPACE_TTL_DAYS = 7;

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

export const newId = (n = 9) => randomBytes(n).toString("base64url");
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const iso = (d: Date | string | null) => (d instanceof Date ? d.toISOString() : String(d ?? ""));

type ProjectRow = typeof projects.$inferSelect;
type SourceRow = typeof sources.$inferSelect;
type AnswerRow = typeof answers.$inferSelect;

const projectOut = (r: ProjectRow): Project => ({ id: r.id, title: r.title, brief: r.brief, questions: r.questions, sample: r.sample, createdAt: iso(r.createdAt) });
const sourceOut = (r: SourceRow): Source => ({ id: r.id, projectId: r.projectId, title: r.title, kind: r.kind, author: r.author, date: r.date, url: r.url, text: r.text, addedAt: iso(r.addedAt) });
const answerOut = (r: AnswerRow): StoredAnswer => ({ ...(r.data as Answer), pinned: r.pinned });

// ---------- Workspaces ----------

/**
 * Makes sure the browser's workspace exists and marks it as seen. A new
 * workspace gets its own copy of the sample project. Returns whether it was
 * created, so the caller can apply the "new workspaces per network" limit
 * before calling with `create: true`.
 */
export async function touchWorkspace(d: Db, ws: string, now = new Date()): Promise<boolean> {
  const updated = await d.update(workspaces).set({ lastSeenAt: now }).where(eq(workspaces.id, ws)).returning({ id: workspaces.id });
  return updated.length > 0;
}

export async function createWorkspace(d: Db, ws: string, now = new Date()): Promise<void> {
  await d.transaction(async (tx) => {
    const made = await tx.insert(workspaces).values({ id: ws, createdAt: now, lastSeenAt: now }).onConflictDoNothing().returning({ id: workspaces.id });
    if (made.length) await createSampleProject(tx, ws, now);
  });
}

/** Deletes everything in a workspace and gives it a fresh sample project. */
export async function resetWorkspace(d: Db, ws: string, now = new Date()): Promise<void> {
  await d.transaction(async (tx) => {
    await tx.delete(projects).where(eq(projects.workspaceId, ws));
    await createSampleProject(tx, ws, now);
  });
}

/** Removes idle workspaces (with everything in them) and expired rate-limit counters. Safe to run repeatedly. */
export async function cleanup(d: Db, now = new Date()): Promise<{ workspaces: number }> {
  const cutoff = new Date(now.getTime() - WORKSPACE_TTL_DAYS * 86_400_000);
  const gone = await d.delete(workspaces).where(lt(workspaces.lastSeenAt, cutoff)).returning({ id: workspaces.id });
  await d.execute(sql`DELETE FROM rate_limits WHERE expires_at < ${now.toISOString()}`);
  return { workspaces: gone.length };
}

// ---------- Projects ----------

export async function createSampleProject(d: Q, ws: string, now = new Date()): Promise<Project> {
  const p = await insertProject(d, ws, { title: SAMPLE_PROJECT.title, brief: SAMPLE_PROJECT.brief }, now, SAMPLE_PROJECT.questions, true);
  for (const [i, s] of SAMPLE_SOURCES.entries()) await insertSource(d, p.id, { ...s, url: null }, new Date(now.getTime() + i));
  return p;
}

export async function createProject(d: Db, ws: string, input: unknown, now = new Date()): Promise<Project> {
  const [n] = await d.select({ n: count() }).from(projects).where(eq(projects.workspaceId, ws));
  if (Number(n?.n ?? 0) >= MAX_PROJECTS) throw new StoreError(409, "too_many_projects", `A workspace can hold up to ${MAX_PROJECTS} projects. Delete one first.`);
  return insertProject(d, ws, input, now);
}

async function insertProject(d: Q, ws: string, input: unknown, now: Date, questions: string[] = [], sample = false): Promise<Project> {
  const parsed = ProjectInput.safeParse(input);
  if (!parsed.success) throw new StoreError(400, "invalid_project", parsed.error.issues[0]?.message ?? "Invalid project.");
  const [row] = await d
    .insert(projects)
    .values({ id: newId(), workspaceId: ws, title: parsed.data.title, brief: parsed.data.brief, questions, sample, createdAt: now })
    .returning();
  return projectOut(row!);
}

export async function listProjects(d: Db, ws: string): Promise<ProjectSummary[]> {
  const rows = await d
    .select({
      p: projects,
      sourceCount: sql<number>`(SELECT COUNT(*) FROM sources s WHERE s.project_id = "projects"."id")`,
      answerCount: sql<number>`(SELECT COUNT(*) FROM answers a WHERE a.project_id = "projects"."id")`,
    })
    .from(projects)
    .where(eq(projects.workspaceId, ws))
    .orderBy(desc(projects.createdAt));
  return rows.map((r) => ({ ...projectOut(r.p), sourceCount: Number(r.sourceCount), answerCount: Number(r.answerCount) }));
}

export async function getProject(d: Q, ws: string, id: string): Promise<Project> {
  const [r] = await d.select().from(projects).where(and(eq(projects.id, id), eq(projects.workspaceId, ws)));
  if (!r) throw new StoreError(404, "project_not_found", "That project doesn't exist.");
  return projectOut(r);
}

export async function deleteProject(d: Db, ws: string, id: string): Promise<void> {
  const gone = await d.delete(projects).where(and(eq(projects.id, id), eq(projects.workspaceId, ws))).returning({ id: projects.id });
  if (!gone.length) throw new StoreError(404, "project_not_found", "That project doesn't exist.");
}

// ---------- Sources ----------

export async function listSources(d: Db, ws: string, projectId: string): Promise<Source[]> {
  await getProject(d, ws, projectId);
  const rows = await d.select().from(sources).where(eq(sources.projectId, projectId)).orderBy(asc(sources.addedAt));
  return rows.map(sourceOut);
}

/**
 * Adds a source. The project row is locked for the count check, so two
 * concurrent adds can't take a project past the limit; the unique text hash
 * catches concurrent duplicates.
 */
export async function addSource(d: Db, ws: string, projectId: string, input: unknown, now = new Date()): Promise<Source> {
  return d.transaction(async (tx) => {
    const [p] = await tx.select({ id: projects.id }).from(projects).where(and(eq(projects.id, projectId), eq(projects.workspaceId, ws))).for("update");
    if (!p) throw new StoreError(404, "project_not_found", "That project doesn't exist.");
    const [n] = await tx.select({ n: count() }).from(sources).where(eq(sources.projectId, projectId));
    if (Number(n?.n ?? 0) >= MAX_SOURCES) throw new StoreError(409, "too_many_sources", `A project can hold up to ${MAX_SOURCES} sources. Remove one first.`);
    return insertSource(tx, projectId, input, now);
  });
}

async function insertSource(d: Q, projectId: string, input: unknown, now: Date): Promise<Source> {
  const parsed = SourceInput.safeParse(input);
  if (!parsed.success) throw new StoreError(400, "invalid_source", parsed.error.issues[0]?.message ?? "Invalid source.");
  const s = parsed.data;
  const [row] = await d
    .insert(sources)
    .values({ id: newId(), projectId, title: s.title, kind: s.kind || "Document", author: s.author, date: s.date, url: s.url, text: s.text, textHash: hash(s.text), addedAt: now })
    .onConflictDoNothing()
    .returning();
  if (!row) throw new StoreError(409, "duplicate_source", "That source is already in this project.");
  return sourceOut(row);
}

/**
 * Removing a source doesn't rewrite old answers: their citations keep the
 * quote, so the answer still reads correctly, and the interface marks the
 * citation as pointing at a removed source.
 */
export async function removeSource(d: Db, ws: string, id: string): Promise<void> {
  const gone = await d
    .delete(sources)
    .where(and(eq(sources.id, id), sql`${sources.projectId} IN (SELECT id FROM ${projects} WHERE workspace_id = ${ws})`))
    .returning({ id: sources.id });
  if (!gone.length) throw new StoreError(404, "source_not_found", "That source doesn't exist.");
}

// ---------- Answers ----------

/** Checks a new question may be asked in this project (it exists here and isn't full). */
export async function assertCanAnswer(d: Db, ws: string, projectId: string): Promise<void> {
  await getProject(d, ws, projectId);
  const [n] = await d.select({ n: count() }).from(answers).where(eq(answers.projectId, projectId));
  if (Number(n?.n ?? 0) >= MAX_ANSWERS) throw new StoreError(409, "too_many_answers", `A project can hold up to ${MAX_ANSWERS} answers. Remove some first.`);
}

export async function saveAnswer(d: Db, a: Answer): Promise<StoredAnswer> {
  await d.insert(answers).values({ id: a.id, projectId: a.projectId, data: a, pinned: false, createdAt: new Date(a.createdAt) });
  return { ...a, pinned: false };
}

export async function listAnswers(d: Db, ws: string, projectId: string): Promise<StoredAnswer[]> {
  await getProject(d, ws, projectId);
  const rows = await d.select().from(answers).where(eq(answers.projectId, projectId)).orderBy(asc(answers.createdAt));
  return rows.map(answerOut);
}

const inWorkspace = (ws: string) => sql`${answers.projectId} IN (SELECT id FROM ${projects} WHERE workspace_id = ${ws})`;

export async function getAnswer(d: Db, ws: string, id: string): Promise<StoredAnswer> {
  const [r] = await d.select().from(answers).where(and(eq(answers.id, id), inWorkspace(ws)));
  if (!r) throw new StoreError(404, "answer_not_found", "That answer doesn't exist.");
  return answerOut(r);
}

export async function setPinned(d: Db, ws: string, id: string, pinned: boolean, now = new Date()): Promise<StoredAnswer> {
  const a = await getAnswer(d, ws, id);
  if (pinned && a.status !== "complete") throw new StoreError(409, "not_pinnable", "Only complete answers can go in the report.");
  await d.update(answers).set({ pinned, pinnedAt: pinned ? now : null }).where(eq(answers.id, id));
  return { ...a, pinned };
}

export async function deleteAnswer(d: Db, ws: string, id: string): Promise<void> {
  await d.delete(answers).where(and(eq(answers.id, id), inWorkspace(ws)));
}

/** Pinned answers, in the order they were pinned: that's the report. */
export async function reportAnswers(d: Db, ws: string, projectId: string): Promise<StoredAnswer[]> {
  await getProject(d, ws, projectId);
  const rows = await d
    .select()
    .from(answers)
    .where(and(eq(answers.projectId, projectId), eq(answers.pinned, true)))
    .orderBy(asc(answers.pinnedAt));
  return rows.map(answerOut);
}
