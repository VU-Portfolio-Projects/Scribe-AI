import Link from "next/link";
import { NewProject } from "@/components/NewProject";
import { ProjectActions, ResetWorkspace } from "@/components/HomeActions";
import { engineMode } from "@/lib/engine";
import { WORKSPACE_TTL_DAYS, listProjects } from "@/lib/store";
import { context } from "@/lib/server";
import { LimitError } from "@/lib/limits";
import { Limited } from "@/components/Limited";

export const dynamic = "force-dynamic";

export default async function Home() {
  let c;
  try {
    c = await context();
  } catch (e) {
    if (e instanceof LimitError) return <Limited message={e.message} />;
    throw e;
  }
  const projects = await listProjects(c.d, c.ws);
  const mode = engineMode();
  return (
    <>
      <a href="#projects-h" className="skip">
        Skip to your projects
      </a>
      <main className="home">
        <header className="home-top">
          <span className="wordmark">Scribe</span>
          <span className={`mode-badge ${mode}`} title={mode === "demo" ? "No API key on this server: answers quote your sources instead of being written" : "Answers are written by Claude"}>
            {mode === "demo" ? "Demo mode" : "Claude"}
          </span>
        </header>

        <section className="hero" aria-labelledby="hero-h">
          <h1 id="hero-h">
            Ask your sources. <span className="hl">Check every answer.</span>
          </h1>
          <p className="lede">
            Scribe answers only from the documents you give it. Every claim links to the exact passage it came from, every quote is checked against the source, and when your sources disagree, it shows you both sides instead of picking one.
          </p>
          <figure className="specimen" aria-label="An example of a cited answer">
            <p className="specimen-q">How much did the pilot cool people&rsquo;s homes?</p>
            <blockquote>
              Indoor temperature at 3 pm was on average <mark>2.1°C lower</mark> in coated homes than in uncoated ones.
            </blockquote>
            <figcaption>
              <span className="letter" aria-hidden>
                A
              </span>
              Cool Roofs Pilot: Year One Report <span className="ok-tag">Quote checked</span>
            </figcaption>
            <div className="specimen-split">
              <span className="num">2.1°C</span> in the report, <span className="num">up to 5°C</span> in the newspaper. <strong>Your sources may disagree.</strong>
            </div>
          </figure>
        </section>

        <section className="projects" aria-labelledby="projects-h">
          <div className="projects-head">
            <div>
              <h2 id="projects-h" tabIndex={-1}>
                Your projects
              </h2>
              <p className="privacy">
                Private to this browser. There are no accounts: a cookie keeps your workspace, and it&rsquo;s deleted after {WORKSPACE_TTL_DAYS} days without a visit.
              </p>
            </div>
            <NewProject />
          </div>
          {projects.length === 0 ? (
            <p className="empty-projects">No projects. Start a new one, or start over to get the sample back.</p>
          ) : (
            <ul className="project-list">
              {projects.map((p) => (
                <li key={p.id} className="project">
                  <Link href={`/p/${p.id}`} className="project-link">
                    <span className="project-title">{p.title}</span>
                    {p.sample && <span className="tag">Sample, fictional sources</span>}
                    <span className="project-meta num">
                      {p.sourceCount} {p.sourceCount === 1 ? "source" : "sources"}, {p.answerCount} {p.answerCount === 1 ? "answer" : "answers"}
                    </span>
                  </Link>
                  <ProjectActions id={p.id} title={p.title} />
                </li>
              ))}
            </ul>
          )}
          <ResetWorkspace />
        </section>
      </main>
    </>
  );
}
