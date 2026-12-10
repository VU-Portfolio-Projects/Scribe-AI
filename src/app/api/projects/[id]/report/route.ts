import { getProject, listSources, reportAnswers } from "@/lib/store";
import { reportMarkdown } from "@/lib/report";
import { fail } from "@/lib/http";
import { context } from "@/lib/server";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const c = await context();
    const p = await getProject(c.d, c.ws, id);
    const md = reportMarkdown(p.title, await reportAnswers(c.d, c.ws, id), await listSources(c.d, c.ws, id));
    const name = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";
    return new Response(md, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${name}.md"`, "cache-control": "private, no-store" } });
  } catch (e) {
    return fail(e);
  }
}
