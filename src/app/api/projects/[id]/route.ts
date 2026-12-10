import { NextResponse } from "next/server";
import { deleteProject, getProject, listAnswers, listSources } from "@/lib/store";
import { engineMode } from "@/lib/engine";
import { fail } from "@/lib/http";
import { context, countWrite } from "@/lib/server";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const c = await context();
    const [project, sources, answers] = await Promise.all([getProject(c.d, c.ws, id), listSources(c.d, c.ws, id), listAnswers(c.d, c.ws, id)]);
    return NextResponse.json({ project, sources, answers, mode: engineMode() });
  } catch (e) {
    return fail(e);
  }
}

export async function DELETE(_req: Request, { params }: Ctx) {
  try {
    const c = await context();
    await countWrite(c);
    await deleteProject(c.d, c.ws, (await params).id);
    return new Response(null, { status: 204 });
  } catch (e) {
    return fail(e);
  }
}
