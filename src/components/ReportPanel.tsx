"use client";
import type { ViewAnswer } from "./AnswerView";
import { Icon } from "./Icon";

interface Props {
  projectId: string;
  pinned: ViewAnswer[];
  onUnpin: (id: string) => void;
  onJump: (id: string) => void;
  onClose: () => void;
}

export function ReportPanel({ projectId, pinned, onUnpin, onJump, onClose }: Props) {
  const quotes = pinned.reduce((n, a) => n + a.blocks.reduce((m, b) => m + b.citations.length, 0), 0);
  return (
    <div className="report" role="region" aria-label="Report">
      <header className="panel-head">
        <div>
          <h2>Report</h2>
          <p className="meta num">
            {pinned.length === 0 ? "Nothing added yet" : `${pinned.length} ${pinned.length === 1 ? "answer" : "answers"}, ${quotes} footnoted ${quotes === 1 ? "quote" : "quotes"}`}
          </p>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close report">
          <Icon name="close" />
        </button>
      </header>
      {pinned.length === 0 ? (
        <div className="report-empty">
          <p>Answers you add to the report are collected here, in the order you add them.</p>
          <p>Export it as Markdown with every citation as a footnote that quotes the source, ready for a doc or a wiki.</p>
        </div>
      ) : (
        <>
          <ol className="report-list">
            {pinned.map((a, i) => (
              <li key={a.id}>
                <span className="report-n num" aria-hidden>
                  {i + 1}
                </span>
                <button type="button" className="report-q" onClick={() => onJump(a.id)}>
                  {a.question}
                  <span className="fine">
                    {a.blocks.filter((b) => b.kind === "finding").length || a.blocks.length} passages
                    {a.disagreements.length ? `, ${a.disagreements.length} possible disagreement${a.disagreements.length > 1 ? "s" : ""}` : ""}
                  </span>
                </button>
                <button type="button" className="icon-btn" onClick={() => onUnpin(a.id)} aria-label={`Take “${a.question}” out of the report`} title="Take out of report">
                  <Icon name="close" />
                </button>
              </li>
            ))}
          </ol>
          <div className="report-actions">
            <a className="btn" href={`/api/projects/${projectId}/report`} download>
              <Icon name="download" /> Download Markdown
            </a>
          </div>
        </>
      )}
    </div>
  );
}
