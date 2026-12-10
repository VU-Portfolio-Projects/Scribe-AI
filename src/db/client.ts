import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { env } from "../env";
import type { Db } from "../lib/store";

const g = globalThis as unknown as { __scribeDb?: Db };

/**
 * One small `pg` pool per server instance. On Vercel, `attachDatabasePool`
 * lets Fluid Compute close idle connections before an instance is suspended.
 */
export function getDb(): Db {
  if (g.__scribeDb) return g.__scribeDb;
  const pool = new Pool({ connectionString: env().DATABASE_URL, max: 5 });
  attachDatabasePool(pool);
  g.__scribeDb = drizzle({ client: pool });
  return g.__scribeDb;
}
