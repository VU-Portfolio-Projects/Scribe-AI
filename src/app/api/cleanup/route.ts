import { handleSchedule } from "@vercel/schedules";
import { getDb } from "@/db/client";
import { cleanup } from "@/lib/store";

/**
 * Daily cleanup, run by the Vercel schedule "cleanup" in vercel.json at 03:00
 * India time. It has the `schedule/v1beta` trigger, so it is a private
 * function: only Vercel's scheduler can invoke it. Deletes workspaces nobody
 * has opened for a week and expired rate-limit counters. Safe to run twice.
 */
export const POST = handleSchedule(async (metadata) => {
  const r = await cleanup(getDb());
  console.log(`[scribe] ${metadata.name} ${metadata.executionId}: removed ${r.workspaces} idle workspaces`);
});
