import { db, getProject, listSources, reportAnswers } from "@/lib/store";
import { reportMarkdown } from "@/lib/report";
import { fail } from "@/lib/http";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const p = getProject(db(), id);
    const md = reportMarkdown(p.title, reportAnswers(db(), id), listSources(db(), id));
    const name = p.title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "report";
    return new Response(md, { headers: { "content-type": "text/markdown; charset=utf-8", "content-disposition": `attachment; filename="${name}.md"` } });
  } catch (e) {
    return fail(e);
  }
}
