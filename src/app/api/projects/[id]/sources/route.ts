import { NextResponse } from "next/server";
import { MAX_SOURCE_CHARS, addSource, getProject } from "@/lib/store";
import { importUrl } from "@/lib/fetch-url";
import { body, fail } from "@/lib/http";
import { LIMITS, hitAll } from "@/lib/limits";
import { context, countWrite } from "@/lib/server";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** Adds a source: either pasted text ({title, text, ...}) or a web page ({url}). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const c = await context();
    const b = await body(req);
    await countWrite(c);
    if (typeof b.url === "string" && b.text === undefined) {
      await getProject(c.d, c.ws, id);
      // Importing makes the server fetch a stranger's URL, so it has its own, tighter limits.
      await hitAll(c.d, [
        [`import:${c.ws}`, LIMITS.importPerWorkspace()],
        [`import-ip:${c.ip}`, LIMITS.importPerIp()],
      ]);
      const page = await importUrl(b.url);
      const host = new URL(page.url).hostname.replace(/^www\./, "");
      return NextResponse.json(await addSource(c.d, c.ws, id, { title: page.title.slice(0, 160), kind: "Web page", author: host, date: "", url: page.url, text: page.text.slice(0, MAX_SOURCE_CHARS) }), { status: 201 });
    }
    return NextResponse.json(await addSource(c.d, c.ws, id, b), { status: 201 });
  } catch (e) {
    return fail(e);
  }
}
