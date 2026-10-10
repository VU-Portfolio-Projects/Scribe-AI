import Link from "next/link";
import { NewProject } from "@/components/NewProject";
import { engineMode } from "@/lib/engine";
import { db, ensureSample, listProjects } from "@/lib/store";

export const dynamic = "force-dynamic";

export default function Home() {
  ensureSample(db());
  const projects = listProjects(db());
  const mode = engineMode();
  return (
    <main className="home">
      <header className="home-top">
        <span className="wordmark">Scribe</span>
        <span className={`mode-badge ${mode}`}>{mode === "demo" ? "Demo mode" : "Claude"}</span>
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
          <h2 id="projects-h">Projects</h2>
          <NewProject />
        </div>
        <ul className="project-list">
          {projects.map((p) => (
            <li key={p.id}>
              <Link href={`/p/${p.id}`} className="project">
                <span className="project-title">{p.title}</span>
                {p.sample && <span className="tag">Sample, fictional sources</span>}
                <span className="project-meta num">
                  {p.sourceCount} {p.sourceCount === 1 ? "source" : "sources"}, {p.answerCount} {p.answerCount === 1 ? "answer" : "answers"}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
