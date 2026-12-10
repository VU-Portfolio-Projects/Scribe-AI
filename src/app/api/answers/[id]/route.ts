import { NextResponse } from "next/server";
import { StoreError, deleteAnswer, getAnswer, setPinned } from "@/lib/store";
import { body, fail } from "@/lib/http";
import { context, countWrite } from "@/lib/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** One answer. Used after Stop, to pick up the partial answer the server saved. */
export async function GET(_req: Request, { params }: Ctx) {
  try {
    const c = await context();
    return NextResponse.json(await getAnswer(c.d, c.ws, (await params).id));
  } catch (e) {
    return fail(e);
  }
}

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const c = await context();
    const b = await body(req);
    if (typeof b.pinned !== "boolean") throw new StoreError(400, "invalid_request", "Send pinned: true or false.");
    await countWrite(c);
    return NextResponse.json(await setPinned(c.d, c.ws, (await params).id, b.pinned));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const c = await context();
    await countWrite(c);
    await deleteAnswer(c.d, c.ws, (await params).id);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
