import { z } from "zod";

const schema = z.object({
  // Postgres connection string: Neon on Vercel (pooled), the local Docker database otherwise.
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, "DATABASE_URL must be a postgres:// connection string"),
});

let cached: z.infer<typeof schema> | undefined;

/** Validated environment, read on first use (not at import) so `next build` needs no secrets. */
export function env(): z.infer<typeof schema> {
  if (cached) return cached;
  const parsed = schema.safeParse({ DATABASE_URL: process.env.DATABASE_URL });
  if (!parsed.success) throw new Error(`Invalid environment: ${parsed.error.issues.map((i) => i.message).join("; ")}`);
  cached = parsed.data;
  return cached;
}
