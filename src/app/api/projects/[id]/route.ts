import { NextResponse } from "next/server";
import { db, deleteProject, getProject, listAnswers, listSources } from "@/lib/store";
import { engineMode } from "@/lib/engine";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    return NextResponse.json({ project: getProject(db(), id), sources: listSources(db(), id), answers: listAnswers(db(), id), mode: engineMode() });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    deleteProject(db(), (await params).id);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
