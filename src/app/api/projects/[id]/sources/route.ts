import { NextResponse } from "next/server";
import { addSource, db } from "@/lib/store";
import { importUrl } from "@/lib/fetch-url";
import { body, fail } from "@/lib/http";

export const dynamic = "force-dynamic";

/** Adds a source: either pasted text ({title, text, ...}) or a web page ({url}). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const b = await body(req);
    if (typeof b.url === "string" && b.text === undefined) {
      const page = await importUrl(b.url);
      const host = new URL(page.url).hostname.replace(/^www\./, "");
      return NextResponse.json(addSource(db(), id, { title: page.title.slice(0, 160), kind: "Web page", author: host, date: "", url: page.url, text: page.text.slice(0, 60_000) }), { status: 201 });
    }
    return NextResponse.json(addSource(db(), id, b), { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
