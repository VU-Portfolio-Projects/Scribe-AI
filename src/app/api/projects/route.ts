import { NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/store";
import { body, fail } from "@/lib/http";
import { context, countWrite } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const c = await context();
    return NextResponse.json(await listProjects(c.d, c.ws));
  } catch (e) {
    return fail(e);
  }
}

export async function POST(req: Request) {
  try {
    const c = await context();
    await countWrite(c);
    return NextResponse.json(await createProject(c.d, c.ws, await body(req)), { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
