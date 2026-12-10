import { NextResponse } from "next/server";
import { StoreError } from "./store";
import { ImportError } from "./fetch-url";
import { LimitError } from "./limits";

/** Turns known errors into a JSON error response; anything else is a 500 without internals. */
export function fail(e: unknown) {
  if (e instanceof LimitError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: 429, headers: { "retry-after": String(e.retryAfterSec) } });
  if (e instanceof StoreError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: e.status });
  if (e instanceof ImportError) return NextResponse.json({ error: { code: "import_failed", message: e.message } }, { status: 422 });
  console.error(e);
  return NextResponse.json({ error: { code: "server_error", message: "Something went wrong on our side." } }, { status: 500 });
}

export const body = async (req: Request): Promise<Record<string, unknown>> => {
  const b = (await req.json().catch(() => null)) as unknown;
  if (!b || typeof b !== "object" || Array.isArray(b)) throw new StoreError(400, "invalid_json", "Send a JSON object.");
  return b as Record<string, unknown>;
};
