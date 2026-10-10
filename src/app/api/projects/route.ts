import { NextResponse } from "next/server";
import { createProject, createSampleProject, db, ensureSample, listProjects } from "@/lib/store";
import { body, fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export function GET() {
  ensureSample(db());
  return NextResponse.json(listProjects(db()));
}

export async function POST(req: Request) {
  try {
    const b = await body(req);
    const p = b.sample === true ? createSampleProject(db()) : createProject(db(), b);
    return NextResponse.json(p, { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
