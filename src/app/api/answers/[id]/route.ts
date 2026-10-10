import { NextResponse } from "next/server";
import { StoreError, db, deleteAnswer, setPinned } from "@/lib/store";
import { body, fail } from "@/lib/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(req: Request, { params }: Ctx) {
  try {
    const b = await body(req);
    if (typeof b.pinned !== "boolean") throw new StoreError(400, "invalid_request", "Send pinned: true or false.");
    return NextResponse.json(setPinned(db(), (await params).id, b.pinned));
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  deleteAnswer(db(), (await params).id);
  return new Response(null, { status: 204 });
}
