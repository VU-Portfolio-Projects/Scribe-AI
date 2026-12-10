"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ApiError, api, readEvents } from "@/lib/client";
import { apply } from "@/lib/run";
import type { Project, StoredAnswer } from "@/lib/store";
import type { Source, StreamEvent } from "@/lib/types";
import type { Citation } from "@/lib/verify";
import { AddSource } from "./AddSource";
import { AnswerView, type ViewAnswer } from "./AnswerView";
import { Icon } from "./Icon";
import { ReportPanel } from "./ReportPanel";
import { SourceViewer } from "./SourceViewer";

type Panel = { kind: "source"; sourceId: string; cite: Citation | null } | { kind: "report" } | { kind: "add" } | null;

interface Props {
  project: Project;
  initialSources: Source[];
  initialAnswers: StoredAnswer[];
  mode: "demo" | "claude";
}

const LETTERS = "ABCDEFGHIJKL";
const toView = (a: StoredAnswer): ViewAnswer => ({ ...a });

export function Workspace({ project, initialSources, initialAnswers, mode }: Props) {
  const [sources, setSources] = useState(initialSources);
  const [answers, setAnswers] = useState<ViewAnswer[]>(initialAnswers.map(toView));
  const [live, setLive] = useState<ViewAnswer | null>(null);
  const [question, setQuestion] = useState("");
  const [panel, setPanel] = useState<Panel>(null);
  const [showSources, setShowSources] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [announce, setAnnounce] = useState("");
  const [dismissedNow, setDemoDismissed] = useState(false);
  const dismissedBefore = useSyncExternalStore(noSubscribe, readDemoNoteHidden, () => false);
  const demoDismissed = dismissedNow || dismissedBefore;
  const ctl = useRef<AbortController | null>(null);
  const convo = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const input = useRef<HTMLTextAreaElement>(null);

  const letterFor = useCallback(
    (id: string) => {
      const i = sources.findIndex((s) => s.id === id);
      return i < 0 ? null : LETTERS[i]!;
    },
    [sources],
  );


  // Follow the stream, unless the reader has scrolled up to read something.
  useEffect(() => {
    const el = convo.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [live, answers.length]);

  const flash = (msg: string, ms = 4000) => {
    setNotice(msg);
    setTimeout(() => setNotice((n) => (n === msg ? null : n)), Math.max(ms, msg.length * 60));
  };

  async function ask(q: string) {
    const text = q.trim();
    if (!text || live) return;
    if (!sources.length) {
      flash("Add a source first. Scribe only answers from your sources.");
      return;
    }
    const controller = new AbortController();
    ctl.current = controller;
    stick.current = true;
    const draft: ViewAnswer = { id: "pending", question: text, mode, status: "streaming", blocks: [], disagreements: [], steps: [], createdAt: new Date().toISOString() };
    setLive(draft);
    setQuestion("");
    setAnnounce("Answering…");
    let serverId: string | null = null;
    let finished = false;
    try {
      const res = await fetch("/api/ask", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ projectId: project.id, question: text }), signal: controller.signal });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: { message: string } } | null;
        throw new ApiError(res.status, "ask_failed", data?.error?.message ?? "Couldn't ask that.");
      }
      await readEvents(res, (e: StreamEvent) => {
        if (e.type === "start") {
          serverId = e.id;
          return;
        }
        if (e.type === "done") {
          finished = true;
          setAnswers((xs) => [...xs, toView(e.answer as StoredAnswer)]);
          setLive(null);
          setAnnounce(summary(e.answer as StoredAnswer));
          return;
        }
        if (e.type === "error") return; // the "done" event carries the error answer
        setLive((cur) => {
          if (!cur) return cur;
          const next: ViewAnswer = { ...cur, blocks: cur.blocks.map((b) => ({ ...b, citations: [...b.citations] })), steps: [...(cur.steps ?? [])] };
          if (e.type === "step") next.steps!.push(e.label);
          else apply(next, e);
          return next;
        });
      });
    } catch (err) {
      if (controller.signal.aborted) {
        setAnnounce("Stopped.");
        await syncStopped(serverId);
      } else {
        setLive(null);
        setQuestion(text);
        flash(err instanceof ApiError ? err.message : "Lost the connection while answering. Try again.");
      }
    } finally {
      if (!finished && !controller.signal.aborted) setLive(null);
      ctl.current = null;
    }
  }

  /** After Stop, the server saves the partial answer. Fetch it so it can be removed or retried like any other. */
  async function syncStopped(id: string | null) {
    setLive((cur) => (cur ? { ...cur, status: "stopped" } : cur));
    for (let i = 0; i < 6 && id; i++) {
      await new Promise((r) => setTimeout(r, 250 + i * 150));
      const saved = await api<StoredAnswer>(`/api/answers/${id}`).catch(() => null);
      if (saved) {
        setAnswers((xs) => [...xs, toView(saved)]);
        setLive(null);
        return;
      }
    }
    // Not saved yet (or the server didn't get that far): keep showing the partial answer locally.
    setLive((cur) => (cur ? { ...cur, id: `local-${Date.now()}` } : cur));
  }

  const stop = () => ctl.current?.abort();

  // Esc stops an answer first; otherwise it closes the open panel or the sources drawer.

  // The sources drawer on small screens takes focus when it opens.
  useEffect(() => {
    if (showSources) document.querySelector<HTMLElement>("#sources h2")?.focus({ preventScroll: true });
  }, [showSources]);

  // Opening a panel moves focus into it; closing it returns focus to whatever opened it.
  const opener = useRef<HTMLElement | null>(null);
  const sideRef = useRef<HTMLElement>(null);
  const panelKey = panel ? (panel.kind === "source" ? `source:${panel.sourceId}` : panel.kind) : null;
  useEffect(() => {
    if (!panelKey) return;
    const h = sideRef.current?.querySelector<HTMLElement>("h2");
    if (h) {
      h.tabIndex = -1;
      h.focus({ preventScroll: true });
    }
  }, [panelKey]);
  const openPanel = (next: Panel) => {
    if (!panel && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    setPanel(next);
  };
  function closePanel() {
    setPanel(null);
    const back = opener.current;
    opener.current = null;
    if (back?.isConnected) requestAnimationFrame(() => back.focus());
    else input.current?.focus();
  }

  const escState = useRef({ panel, showSources, closePanel });
  useEffect(() => {
    escState.current = { panel, showSources, closePanel };
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (ctl.current) ctl.current.abort();
      else if (escState.current.panel) escState.current.closePanel();
      else if (escState.current.showSources) setShowSources(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function pin(id: string, pinned: boolean) {
    setAnswers((xs) => xs.map((a) => (a.id === id ? { ...a, pinned } : a)));
    try {
      await api(`/api/answers/${id}`, { method: "PATCH", json: { pinned } });
      setAnnounce(pinned ? "Added to the report." : "Taken out of the report.");
    } catch (err) {
      setAnswers((xs) => xs.map((a) => (a.id === id ? { ...a, pinned: !pinned } : a)));
      flash(err instanceof ApiError ? err.message : "Couldn't update the report.");
    }
  }

  async function removeAnswer(id: string) {
    const before = answers;
    setAnswers((xs) => xs.filter((a) => a.id !== id));
    try {
      await api(`/api/answers/${id}`, { method: "DELETE" });
      setAnnounce("Answer removed.");
    } catch {
      setAnswers(before);
      flash("Couldn't remove that answer.");
    }
  }

  async function removeSource(id: string) {
    setConfirmRemove(null);
    try {
      await api(`/api/sources/${id}`, { method: "DELETE" });
      setSources((xs) => xs.filter((s) => s.id !== id));
      if (panel?.kind === "source" && panel.sourceId === id) setPanel(null);
      flash("Source removed. Earlier answers keep their quotes, marked as from a removed source.");
    } catch (err) {
      flash(err instanceof ApiError ? err.message : "Couldn't remove that source.");
    }
  }

  const openCite = (c: Citation) => {
    openPanel({ kind: "source", sourceId: c.sourceId, cite: c });
    setShowSources(false);
  };

  const pinned = useMemo(() => answers.filter((a) => a.pinned), [answers]);
  const activeCite = panel?.kind === "source" ? panel.cite : null;
  const viewing = panel?.kind === "source" ? sources.find((s) => s.id === panel.sourceId) ?? null : null;
  const empty = answers.length === 0 && !live;

  return (
    <div className={`ws${panel ? " has-panel" : ""}`}>
      <a href="#q" className="skip">
        Skip to the question box
      </a>
      <header className="topbar">
        <Link href="/" className="wordmark" aria-label="Scribe, all projects">
          Scribe
        </Link>
        <div className="top-title">
          <h1>{project.title}</h1>
          {project.sample && <span className="tag small">Fictional sources</span>}
        </div>
        <div className="top-actions">
          <button type="button" className="btn ghost small only-narrow" onClick={() => setShowSources((v) => !v)} aria-expanded={showSources} aria-controls="sources">
            <Icon name="sources" /> Sources <span className="num">({sources.length})</span>
          </button>
          <span className={`mode-badge ${mode}`} title={mode === "demo" ? "No API key set: Scribe quotes passages instead of writing" : "Answers are written by Claude"}>
            {mode === "demo" ? "Demo mode" : "Claude"}
          </span>
          <button type="button" className={`btn small${panel?.kind === "report" ? "" : " ghost"}`} onClick={() => (panel?.kind === "report" ? closePanel() : openPanel({ kind: "report" }))} aria-pressed={panel?.kind === "report"}>
            <Icon name="report" /> Report <span className="count-pill num">{pinned.length}</span>
          </button>
        </div>
      </header>

      <aside id="sources" className={`sources${showSources ? " open" : ""}`} aria-label="Sources">
        <div className="sources-head">
          <h2 tabIndex={-1}>
            Sources <span className="num muted">{sources.length}</span>
          </h2>
          <button type="button" className="btn small" onClick={() => (openPanel({ kind: "add" }), setShowSources(false))}>
            <Icon name="plus" /> Add
          </button>
        </div>
        <p className="fine sources-note">Answers come only from these. Nothing else is used.</p>
        {sources.length === 0 ? (
          <p className="sources-empty">No sources yet. Add a report, an article or your notes to start asking questions.</p>
        ) : (
          <ul className="source-list">
            {sources.map((s, i) => {
              const active = panel?.kind === "source" && panel.sourceId === s.id;
              return (
                <li key={s.id} className={active ? "active" : undefined}>
                  <button type="button" className="source" onClick={() => (openPanel({ kind: "source", sourceId: s.id, cite: null }), setShowSources(false))} aria-current={active || undefined}>
                    <span className="letter" aria-hidden>
                      {LETTERS[i]}
                    </span>
                    <span className="source-text">
                      <span className="source-title">{s.title}</span>
                      <span className="source-meta">
                        {s.kind}
                        {s.date ? `, ${s.date}` : ""}
                      </span>
                    </span>
                  </button>
                  {confirmRemove === s.id ? (
                    <span className="confirm">
                      <button type="button" className="link bad" onClick={() => void removeSource(s.id)}>
                        Remove
                      </button>
                      <button type="button" className="link" onClick={() => setConfirmRemove(null)}>
                        Keep
                      </button>
                    </span>
                  ) : (
                    <button type="button" className="icon-btn subtle" onClick={() => setConfirmRemove(s.id)} aria-label={`Remove ${s.title}`} title="Remove">
                      <Icon name="trash" size={16} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <main className="convo-wrap">
        <div
          className="convo"
          ref={convo}
          onScroll={(e) => {
            const el = e.currentTarget;
            stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
          }}
        >
          <p className="narrow-title" aria-hidden>
            {project.title}
          </p>
          {mode === "demo" && !demoDismissed && (
            <div className="demo-note" role="note">
              <p>
                <strong>Demo mode.</strong> No API key is set, so Scribe doesn&rsquo;t write answers: it finds the sentences in your sources that answer the question and quotes them, each checked against the source. Set <code>ANTHROPIC_API_KEY</code> and Claude writes the answers, with the same citations and checks.
              </p>
              <button
                type="button"
                className="icon-btn"
                aria-label="Hide this note"
                onClick={() => {
                  setDemoDismissed(true);
                  try {
                    localStorage.setItem("scribe:demo-note", "hidden");
                  } catch {
                    /* ignore */
                  }
                }}
              >
                <Icon name="close" />
              </button>
            </div>
          )}

          {empty && (
            <section className="intro" aria-labelledby="intro-h">
              <h2 id="intro-h">{project.brief ? "The question" : "Ask your sources"}</h2>
              {project.brief && <p className="brief reading">{project.brief}</p>}
              {project.questions.length > 0 && (
                <>
                  <h3>Try asking</h3>
                  <ul className="suggest">
                    {project.questions.map((q) => (
                      <li key={q}>
                        <button type="button" onClick={() => void ask(q)} disabled={!sources.length}>
                          {q}
                          <Icon name="arrow" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </section>
          )}

          {answers.map((a) => (
            <div key={a.id} id={`answer-${a.id}`} className="answer-slot">
              <AnswerView
                a={a}
                letterFor={letterFor}
                onCite={openCite}
                activeCite={activeCite}
                onPin={(p) => void pin(a.id, p)}
                onRemove={() => void removeAnswer(a.id)}
                onRetry={a.status === "stopped" || a.status === "error" ? () => void ask(a.question) : undefined}
              />
            </div>
          ))}
          {live && (
            <div className="answer-slot">
              <AnswerView a={live} letterFor={letterFor} onCite={openCite} activeCite={activeCite} onRetry={live.status === "stopped" ? () => (setLive(null), void ask(live.question)) : undefined} />
            </div>
          )}
        </div>

        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
        >
          {notice && (
            <p className="notice" role="status">
              {notice}
            </p>
          )}
          <label htmlFor="q" className="vh">
            Ask a question about your sources
          </label>
          <textarea
            id="q"
            ref={input}
            value={question}
            rows={1}
            maxLength={500}
            placeholder={sources.length ? `Ask about your ${sources.length} source${sources.length === 1 ? "" : "s"}…` : "Add a source to start asking"}
            onChange={(e) => {
              setQuestion(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void ask(question);
              }
            }}
          />
          {live?.status === "streaming" ? (
            <button type="button" className="btn stop" onClick={stop}>
              <Icon name="stop" /> Stop <kbd>Esc</kbd>
            </button>
          ) : (
            <button type="submit" className="btn" disabled={!question.trim() || !sources.length}>
              Ask
            </button>
          )}
        </form>
      </main>

      {panel && (
        <aside ref={sideRef} className="side" aria-label={panel.kind === "report" ? "Report" : panel.kind === "add" ? "Add a source" : "Source"}>
          {panel.kind === "source" && <SourceViewer source={viewing} letter={viewing ? letterFor(viewing.id) : null} cite={panel.cite} onClose={closePanel} />}
          {panel.kind === "report" && (
            <ReportPanel
              projectId={project.id}
              pinned={pinned}
              onUnpin={(id) => void pin(id, false)}
              onJump={(id) => document.getElementById(`answer-${id}`)?.scrollIntoView({ behavior: "smooth", block: "start" })}
              onClose={closePanel}
            />
          )}
          {panel.kind === "add" && (
            <AddSource
              projectId={project.id}
              onClose={closePanel}
              onAdded={(s) => {
                setSources((xs) => [...xs, s]);
                setPanel({ kind: "source", sourceId: s.id, cite: null });
                flash(`Added “${s.title}”.`);
              }}
            />
          )}
        </aside>
      )}
      {showSources && <button type="button" className="scrim only-narrow" aria-label="Close sources" tabIndex={-1} onClick={() => setShowSources(false)} />}
      {panel && <button type="button" className="scrim panel-scrim" aria-label="Close panel" tabIndex={-1} onClick={closePanel} />}

      <div className="vh" aria-live="polite" role="status">
        {announce}
      </div>
    </div>
  );
}

const noSubscribe = () => () => {};
function readDemoNoteHidden(): boolean {
  try {
    return localStorage.getItem("scribe:demo-note") === "hidden";
  } catch {
    return false;
  }
}

function summary(a: StoredAnswer): string {
  if (a.status === "no_answer") return "Your sources don't cover this.";
  if (a.status === "error") return `Couldn't finish: ${a.error ?? "error"}`;
  if (a.status === "stopped") return "Stopped.";
  const n = a.blocks.reduce((m, b) => m + b.citations.length, 0);
  const bad = a.blocks.reduce((m, b) => m + b.citations.filter((c) => c.verified === false).length, 0);
  return `Answer ready with ${n} quoted ${n === 1 ? "passage" : "passages"}${bad ? `, ${bad} not found in the source` : ", all checked"}.${a.disagreements.length ? " The sources may disagree; see the note under the answer." : ""}`;
}
