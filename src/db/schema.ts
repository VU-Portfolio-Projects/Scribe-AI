import { sql } from "drizzle-orm";
import { boolean, index, integer, jsonb, pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

/**
 * A workspace is one browser's private space in the public demo. The id is a
 * random value held in an http-only cookie; there are no accounts.
 */
export const workspaces = pgTable("workspaces", {
  id: text("id").primaryKey(),
  createdAt: ts("created_at").notNull().defaultNow(),
  lastSeenAt: ts("last_seen_at").notNull().defaultNow(),
}, (t) => [index("workspaces_last_seen").on(t.lastSeenAt)]);

export const projects = pgTable(
  "projects",
  {
    id: text("id").primaryKey(),
    workspaceId: text("workspace_id")
      .notNull()
      .references(() => workspaces.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    brief: text("brief").notNull(),
    questions: jsonb("questions").$type<string[]>().notNull(),
    sample: boolean("sample").notNull().default(false),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("projects_workspace").on(t.workspaceId, t.createdAt)],
);

export const sources = pgTable(
  "sources",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    kind: text("kind").notNull(),
    author: text("author").notNull(),
    date: text("date").notNull(),
    url: text("url"),
    text: text("text").notNull(),
    /** sha256 of the text, so a project can't hold the same source twice even under concurrent adds. */
    textHash: text("text_hash").notNull(),
    addedAt: ts("added_at").notNull(),
  },
  (t) => [index("sources_project").on(t.projectId, t.addedAt), uniqueIndex("sources_project_text").on(t.projectId, t.textHash)],
);

export const answers = pgTable(
  "answers",
  {
    id: text("id").primaryKey(),
    projectId: text("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    /** The whole Answer (blocks, citations, disagreements) as written by the engine. */
    data: jsonb("data").notNull(),
    pinned: boolean("pinned").notNull().default(false),
    pinnedAt: ts("pinned_at"),
    createdAt: ts("created_at").notNull(),
  },
  (t) => [index("answers_project").on(t.projectId, t.createdAt)],
);

/** Fixed-window counters for abuse limits. One row per key; the window rolls over in place. */
export const rateLimits = pgTable("rate_limits", {
  key: text("key").primaryKey(),
  windowStart: ts("window_start").notNull(),
  count: integer("count").notNull().default(0),
  expiresAt: ts("expires_at").notNull().default(sql`now()`),
});
