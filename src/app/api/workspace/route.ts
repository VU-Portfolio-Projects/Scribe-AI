import { resetWorkspace } from "@/lib/store";
import { fail } from "@/lib/http";
import { context, countWrite } from "@/lib/server";

export const dynamic = "force-dynamic";

/** Starts this browser's workspace over: every project goes, a fresh sample comes back. */
export async function DELETE() {
  try {
    const c = await context();
    await countWrite(c);
    await resetWorkspace(c.d, c.ws);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
