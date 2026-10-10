"use client";
import { unitLabel, type Disagreement } from "@/lib/conflicts";
import type { Citation } from "@/lib/verify";
import type { AnswerBlock, AnswerStatus } from "@/lib/types";
import { Icon } from "./Icon";

export interface ViewAnswer {
  id: string;
  question: string;
  mode: "demo" | "claude";
  status: AnswerStatus | "streaming";
  blocks: AnswerBlock[];
  disagreements: Disagreement[];
  steps?: string[];
  error?: string;
  pinned?: boolean;
  createdAt: string;
}

interface Props {
  a: ViewAnswer;
  letterFor: (sourceId: string) => string | null;
  onCite: (c: Citation) => void;
  onPin?: (pinned: boolean) => void;
  onRemove?: () => void;
  onRetry?: () => void;
  activeCite?: Citation | null;
}


export function AnswerView({ a, letterFor, onCite, onPin, onRemove, onRetry, activeCite }: Props) {
  const streaming = a.status === "streaming";
  const cites = a.blocks.flatMap((b) => b.citations);
  const unverified = cites.filter((c) => c.verified === false).length;
  return (
    <article className="answer" aria-busy={streaming} aria-labelledby={`q-${a.id}`}>
      <header className="answer-head">
        <h2 id={`q-${a.id}`} className="question">
          {a.question}
        </h2>
        {!streaming && (
          <div className="answer-actions">
            {a.status === "complete" && onPin && (
              <button type="button" className={`pin${a.pinned ? " on" : ""}`} aria-pressed={!!a.pinned} onClick={() => onPin(!a.pinned)}>
                <Icon name={a.pinned ? "check" : "plus"} />
                {a.pinned ? "In report" : "Add to report"}
              </button>
            )}
            {onRemove && (
              <button type="button" className="icon-btn" onClick={onRemove} aria-label={`Remove the answer to “${a.question}”`} title="Remove">
                <Icon name="trash" />
              </button>
            )}
          </div>
        )}
      </header>

      {streaming && a.steps && a.steps.length > 0 && (
        <ol className="steps" aria-label="Progress">
          {a.steps.map((s, i) => (
            <li key={i} className={i === a.steps!.length - 1 ? "now" : "done"}>
              <span className="step-mark" aria-hidden>
                {i === a.steps!.length - 1 ? <span className="spinner" /> : <Icon name="check" />}
              </span>
              {s}
            </li>
          ))}
        </ol>
      )}

      {a.status === "no_answer" ? (
        <div className="callout none" role="note">
          <Icon name="search-off" />
          <div>
            <strong>Not in your sources</strong>
            <p>{a.blocks[0]?.text || "Your sources don't seem to cover this."}</p>
          </div>
        </div>
      ) : (
        <div className="answer-body">
          {a.blocks.map((b, i) =>
            b.kind === "finding" ? (
              <figure key={i} className="finding">
                <blockquote>{b.text}</blockquote>
                {b.citations.map((c, j) => (
                  <figcaption key={j}>
                    <CiteButton c={c} letter={letterFor(c.sourceId)} onCite={onCite} active={same(c, activeCite)} long />
                  </figcaption>
                ))}
              </figure>
            ) : (
              <p key={i} className="prose">
                {b.text}
                {b.citations.map((c, j) => (
                  <CiteButton key={j} c={c} letter={letterFor(c.sourceId)} onCite={onCite} active={same(c, activeCite)} />
                ))}
              </p>
            ),
          )}
          {streaming && <span className="caret" aria-hidden />}
        </div>
      )}

      {a.disagreements.length > 0 && (
        <section className="callout disagree" aria-label="Sources may disagree">
          <Icon name="split" />
          <div>
            <strong>Your sources may disagree</strong>
            <p className="fine">Each source&rsquo;s closest figure is shown. Check the context before choosing: they may be measuring different things.</p>
            {a.disagreements.map((d) => (
              <div key={d.unit} className="figures">
                <h3>{unitLabel(d.unit)}</h3>
                <ul>
                  {d.figures.map((f, i) => (
                    <li key={i}>
                      <span className="fig num">{f.text}</span>
                      <button
                        type="button"
                        className="fig-src"
                        onClick={() => onCite({ sourceId: f.sourceId, sourceTitle: f.sourceTitle, start: f.start, end: f.end, quote: f.sentence, verified: true })}
                      >
                        <span className="letter" aria-hidden>
                          {letterFor(f.sourceId) ?? "–"}
                        </span>
                        <span>{f.sourceTitle}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {!streaming && (
        <footer className="answer-foot">
          {a.status === "stopped" && (
            <p className="state">
              <Icon name="stop" /> Stopped before the end. What&rsquo;s above is partial.
              {onRetry && (
                <button type="button" className="link" onClick={onRetry}>
                  Ask again
                </button>
              )}
            </p>
          )}
          {a.status === "error" && (
            <p className="state bad" role="alert">
              <Icon name="alert" /> {a.error ?? "Something went wrong."}
              {onRetry && (
                <button type="button" className="link" onClick={onRetry}>
                  Try again
                </button>
              )}
            </p>
          )}
          {a.status === "complete" && cites.length > 0 && (
            <p className={`state${unverified ? " warn" : " ok"}`}>
              <Icon name={unverified ? "alert" : "shield"} />
              {unverified
                ? `${unverified} of ${cites.length} quotes couldn't be found in the source. They're marked.`
                : `${cites.length === 1 ? "The quote was" : `All ${cites.length} quotes were`} checked against the source text.`}
            </p>
          )}
          <p className="mode">{a.mode === "demo" ? "Demo mode: quoted, not written" : "Written by Claude from your sources"}</p>
        </footer>
      )}
    </article>
  );
}

const same = (a: Citation, b?: Citation | null) => !!b && a.sourceId === b.sourceId && a.start === b.start && a.end === b.end;

function CiteButton({ c, letter, onCite, active, long }: { c: Citation; letter: string | null; onCite: (c: Citation) => void; active: boolean; long?: boolean }) {
  const gone = letter === null;
  const status = c.verified === false ? "Not found in source" : gone ? "Source removed" : "Checked";
  return (
    <button
      type="button"
      className={`cite${long ? " long" : ""}${c.verified === false ? " unverified" : ""}${gone ? " gone" : ""}${active ? " active" : ""}`}
      onClick={() => onCite(c)}
      aria-label={`${long ? "" : "Citation: "}${c.sourceTitle}. ${status}. Show in source.`}
      title={long ? undefined : `${c.sourceTitle}: “${c.quote.slice(0, 120)}${c.quote.length > 120 ? "…" : ""}”`}
    >
      <span className="letter" aria-hidden>
        {letter ?? "×"}
      </span>
      {long && <span className="cite-title">{c.sourceTitle}</span>}
      {c.verified === false ? (
        <span className="cite-flag" aria-hidden>
          <Icon name="alert" />
          {long && "not found in source"}
        </span>
      ) : (
        long && (
          <span className="cite-ok" aria-hidden>
            <Icon name="check" />
          </span>
        )
      )}
    </button>
  );
}
