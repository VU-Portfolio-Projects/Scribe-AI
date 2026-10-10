"use client";
import { useEffect, useMemo, useRef } from "react";
import type { Source } from "@/lib/types";
import type { Citation } from "@/lib/verify";
import { Icon } from "./Icon";

interface Props {
  source: Source | null;
  letter: string | null;
  cite: Citation | null;
  onClose: () => void;
}

/** Shows a whole source with the cited passage highlighted and scrolled into view. */
export function SourceViewer({ source, letter, cite, onClose }: Props) {
  const markRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);

  const paras = useMemo(() => {
    if (!source) return [];
    const out: Array<{ start: number; end: number }> = [];
    const re = /\n{2,}/g;
    let last = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(source.text))) {
      out.push({ start: last, end: m.index });
      last = m.index + m[0].length;
    }
    out.push({ start: last, end: source.text.length });
    return out;
  }, [source]);

  useEffect(() => {
    if (markRef.current) markRef.current.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    else bodyRef.current?.scrollTo({ top: 0 });
  }, [cite, source]);

  const range = cite && cite.verified !== false && source && cite.sourceId === source.id ? cite : null;

  return (
    <div className="viewer" role="region" aria-label={source ? `Source: ${source.title}` : "Source"}>
      <header className="panel-head">
        <div className="viewer-title">
          {letter && (
            <span className="letter big" aria-hidden>
              {letter}
            </span>
          )}
          <div>
            <h2>{source?.title ?? cite?.sourceTitle ?? "Source"}</h2>
            {source && <p className="meta">{[source.kind, source.author, source.date].filter(Boolean).join(", ")}</p>}
          </div>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close source">
          <Icon name="close" />
        </button>
      </header>

      {cite && cite.verified === false && (
        <div className="callout warnbox" role="note">
          <Icon name="alert" />
          <div>
            <strong>This quote couldn&rsquo;t be found in the source</strong>
            <p>
              Treat the claim as unsupported. The quote given was: <q>{cite.quote}</q>
            </p>
          </div>
        </div>
      )}
      {cite?.correctedStart !== undefined && cite.verified && (
        <p className="fine pad">The citation pointed at the wrong place in the source. Scribe found the quote and corrected it.</p>
      )}

      {!source ? (
        <div className="callout none pad" role="note">
          <Icon name="trash" />
          <div>
            <strong>This source has been removed</strong>
            {cite && (
              <p>
                The quoted passage was: <q>{cite.quote}</q>
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="viewer-body reading" ref={bodyRef} tabIndex={0} aria-label="Source text">
          {source.url && (
            <p className="fine">
              <a href={source.url} target="_blank" rel="noreferrer noopener">
                {source.url}
              </a>
            </p>
          )}
          {paras.map((p, i) => {
            const text = source.text.slice(p.start, p.end);
            if (!range || range.end <= p.start || range.start >= p.end) return <p key={i}>{text}</p>;
            const a = Math.max(range.start, p.start) - p.start;
            const b = Math.min(range.end, p.end) - p.start;
            const first = range.start >= p.start;
            return (
              <p key={i}>
                {text.slice(0, a)}
                <mark ref={first ? markRef : undefined}>
                  {first && <span className="vh">Cited passage: </span>}
                  {text.slice(a, b)}
                </mark>
                {text.slice(b)}
              </p>
            );
          })}
        </div>
      )}
    </div>
  );
}
