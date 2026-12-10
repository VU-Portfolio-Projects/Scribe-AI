import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Workspace } from "@/components/Workspace";
import { engineMode } from "@/lib/engine";
import { StoreError, getProject, listAnswers, listSources } from "@/lib/store";
import { context } from "@/lib/server";
import { LimitError } from "@/lib/limits";
import { Limited } from "@/components/Limited";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

async function load(id: string) {
  const c = await context();
  try {
    const [project, sources, answers] = await Promise.all([getProject(c.d, c.ws, id), listSources(c.d, c.ws, id), listAnswers(c.d, c.ws, id)]);
    return { project, sources, answers };
  } catch (e) {
    if (e instanceof StoreError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  try {
    const c = await context();
    return { title: (await getProject(c.d, c.ws, (await params).id)).title };
  } catch {
    return { title: "Project not found" };
  }
}

export default async function ProjectPage({ params }: Props) {
  let data;
  try {
    data = await load((await params).id);
  } catch (e) {
    if (e instanceof LimitError) return <Limited message={e.message} />;
    throw e;
  }
  const { project, sources, answers } = data;
  return <Workspace project={project} initialSources={sources} initialAnswers={answers} mode={engineMode()} />;
}
