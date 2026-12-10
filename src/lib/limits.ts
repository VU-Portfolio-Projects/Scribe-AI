import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import type { Db } from "./store";
import { StoreError } from "./store";

/**
 * Abuse limits for the public demo, kept in Postgres so they hold across
 * every function instance (no extra service to provision). Each limit is a
 * fixed window counter: one row per key, reset in place when a new window
 * starts.
 */

export interface Limit {
  /** Shown in the error message, e.g. "questions". */
  what: string;
  max: number;
  windowSec: number;
}

const num = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v > 0 ? v : fallback;
};

/** All limits in one place. Every number can be changed with an environment variable. */
export const LIMITS = {
  newWorkspacePerIp: (): Limit => ({ what: "new workspaces from your network", max: num("SCRIBE_LIMIT_NEW_WORKSPACES_PER_HOUR", 20), windowSec: 3600 }),
  askDemoPerWorkspace: (): Limit => ({ what: "questions", max: num("SCRIBE_LIMIT_DEMO_ASKS_PER_HOUR", 60), windowSec: 3600 }),
  askDemoPerIp: (): Limit => ({ what: "questions from your network", max: num("SCRIBE_LIMIT_DEMO_ASKS_PER_HOUR", 60) * 2, windowSec: 3600 }),
  askClaudePerWorkspace: (): Limit => ({ what: "Claude questions", max: num("SCRIBE_LIMIT_CLAUDE_ASKS_PER_HOUR", 15), windowSec: 3600 }),
  askClaudePerIp: (): Limit => ({ what: "Claude questions from your network", max: num("SCRIBE_LIMIT_CLAUDE_ASKS_PER_HOUR", 15) * 2, windowSec: 3600 }),
  askClaudePerDay: (): Limit => ({ what: "Claude questions today across the whole demo", max: num("SCRIBE_LIMIT_CLAUDE_ASKS_PER_DAY", 200), windowSec: 86_400 }),
  importPerWorkspace: (): Limit => ({ what: "web page imports", max: num("SCRIBE_LIMIT_IMPORTS_PER_HOUR", 10), windowSec: 3600 }),
  importPerIp: (): Limit => ({ what: "web page imports from your network", max: num("SCRIBE_LIMIT_IMPORTS_PER_HOUR", 10) * 2, windowSec: 3600 }),
  writePerWorkspace: (): Limit => ({ what: "changes", max: num("SCRIBE_LIMIT_WRITES_PER_HOUR", 120), windowSec: 3600 }),
};

/** Most text Claude mode sends in one question (all sources together). About 30,000 tokens by default. */
export const claudeMaxChars = () => num("SCRIBE_CLAUDE_MAX_CHARS", 120_000);

export class LimitError extends StoreError {
  constructor(
    limit: Limit,
    public readonly retryAfterSec: number,
  ) {
    super(429, "rate_limited", `You've reached the demo's limit on ${limit.what} (${limit.max} ${limit.windowSec >= 86_400 ? "a day" : "an hour"}). Try again in ${wait(retryAfterSec)}.`);
  }
}

const wait = (s: number) => (s < 90 ? "a minute" : s < 5400 ? `${Math.ceil(s / 60)} minutes` : `${Math.ceil(s / 3600)} hours`);

/**
 * Counts one use of `key` against `limit`. Throws LimitError when over. The
 * increment and the read are one statement, so concurrent requests can't
 * both slip under the limit.
 */
export async function hit(d: Db, key: string, limit: Limit, now = new Date()): Promise<{ count: number; remaining: number }> {
  const winMs = limit.windowSec * 1000;
  const start = new Date(Math.floor(now.getTime() / winMs) * winMs);
  const expires = new Date(start.getTime() + winMs);
  const res = await d.execute(sql`
    INSERT INTO rate_limits (key, window_start, count, expires_at)
    VALUES (${key}, ${start.toISOString()}, 1, ${expires.toISOString()})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start = EXCLUDED.window_start THEN rate_limits.count + 1 ELSE 1 END,
      window_start = EXCLUDED.window_start,
      expires_at = EXCLUDED.expires_at
    RETURNING count`);
  const rows = (Array.isArray(res) ? res : (res as { rows: unknown[] }).rows) as Array<{ count: number | string }>;
  const n = Number(rows[0]?.count ?? 1);
  if (n > limit.max) throw new LimitError(limit, Math.max(1, Math.round((expires.getTime() - now.getTime()) / 1000)));
  return { count: n, remaining: limit.max - n };
}

/** Checks several limits; all are counted, and the first one over is reported. */
export async function hitAll(d: Db, checks: Array<[string, Limit]>, now = new Date()): Promise<void> {
  let first: LimitError | null = null;
  for (const [key, limit] of checks) {
    try {
      await hit(d, key, limit, now);
    } catch (e) {
      if (!(e instanceof LimitError)) throw e;
      first ??= e;
    }
  }
  if (first) throw first;
}

/** A short, salted hash of the client address, so raw IPs are never stored. */
export function clientKey(headers: Headers): string {
  const ip = headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return createHash("sha256").update(`scribe:${ip}`).digest("base64url").slice(0, 22);
}
