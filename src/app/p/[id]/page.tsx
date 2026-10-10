import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Workspace } from "@/components/Workspace";
import { engineMode } from "@/lib/engine";
import { StoreError, db, getProject, listAnswers, listSources } from "@/lib/store";

export const dynamic = "force-dynamic";
type Props = { params: Promise<{ id: string }> };

function load(id: string) {
  try {
    return { project: getProject(db(), id), sources: listSources(db(), id), answers: listAnswers(db(), id) };
  } catch (e) {
    if (e instanceof StoreError && e.status === 404) notFound();
    throw e;
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: load((await params).id).project.title };
}

export default async function ProjectPage({ params }: Props) {
  const { project, sources, answers } = load((await params).id);
  return <Workspace project={project} initialSources={sources} initialAnswers={answers} mode={engineMode()} />;
}
