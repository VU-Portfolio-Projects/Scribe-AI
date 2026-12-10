import { removeSource } from "@/lib/store";
import { fail } from "@/lib/http";
import { context, countWrite } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const c = await context();
    await countWrite(c);
    await removeSource(c.d, c.ws, (await params).id);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
