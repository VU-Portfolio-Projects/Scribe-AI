"use client";
import { useRef, useState } from "react";
import { ApiError, api } from "@/lib/client";
import type { Source } from "@/lib/types";
import { Icon } from "./Icon";

const KINDS = ["Report", "Article", "Study", "Interview notes", "Survey", "Policy document", "Other"];
const MAX = 60_000;

interface Props {
  projectId: string;
  onAdded: (s: Source) => void;
  onClose: () => void;
}

export function AddSource({ projectId, onAdded, onClose }: Props) {
  const [tab, setTab] = useState<"paste" | "url">("paste");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState("Report");
  const [author, setAuthor] = useState("");
  const [date, setDate] = useState("");
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const s = await api<Source>(`/api/projects/${projectId}/sources`, { method: "POST", json: tab === "url" ? { url } : { title, kind, author, date, text } });
      onAdded(s);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add that source.");
    } finally {
      setBusy(false);
    }
  }

  /** Arrow keys move between the two tabs, as a tablist should. */
  function onTabKey(e: React.KeyboardEvent) {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight" && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault();
    const next = tab === "paste" ? "url" : "paste";
    const to = e.key === "Home" ? "paste" : e.key === "End" ? "url" : next;
    setTab(to);
    document.getElementById(`tab-${to}`)?.focus();
  }

  async function pickFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    if (!/\.(txt|md|markdown)$/i.test(f.name) && !f.type.startsWith("text/")) {
      setError("Only plain text and Markdown files can be read here. For a PDF or Word file, copy the text and paste it.");
      return;
    }
    if (f.size > 400_000) {
      setError("That file is too large.");
      return;
    }
    const t = await f.text();
    setText(t.slice(0, MAX));
    if (!title) setTitle(f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
  }

  return (
    <div className="add" role="region" aria-label="Add a source">
      <header className="panel-head">
        <h2>Add a source</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <Icon name="close" />
        </button>
      </header>
      <div className="tabs" role="tablist" aria-label="How to add it" onKeyDown={onTabKey}>
        <button type="button" role="tab" id="tab-paste" aria-controls="panel-add" aria-selected={tab === "paste"} tabIndex={tab === "paste" ? 0 : -1} onClick={() => setTab("paste")}>
          <Icon name="doc" /> Paste or upload text
        </button>
        <button type="button" role="tab" id="tab-url" aria-controls="panel-add" aria-selected={tab === "url"} tabIndex={tab === "url" ? 0 : -1} onClick={() => setTab("url")}>
          <Icon name="link" /> Web page
        </button>
      </div>
      <form onSubmit={submit} className="add-form" role="tabpanel" id="panel-add" aria-labelledby={tab === "paste" ? "tab-paste" : "tab-url"}>
        {tab === "paste" ? (
          <>
            <label className="field">
              <span>Title</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={160} placeholder="e.g. Annual heat action plan 2025" />
            </label>
            <div className="row3">
              <label className="field">
                <span>Type</span>
                <select value={kind} onChange={(e) => setKind(e.target.value)}>
                  {KINDS.map((k) => (
                    <option key={k}>{k}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Author or publisher</span>
                <input value={author} onChange={(e) => setAuthor(e.target.value)} maxLength={120} />
              </label>
              <label className="field">
                <span>Date</span>
                <input value={date} onChange={(e) => setDate(e.target.value)} maxLength={40} placeholder="e.g. May 2026" />
              </label>
            </div>
            <label className="field">
              <span className="field-top">
                Text
                <span className={`count num${text.length > MAX * 0.95 ? " over" : ""}`}>
                  {text.length.toLocaleString("en")} / {MAX.toLocaleString("en")}
                </span>
              </span>
              <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, MAX))} required rows={10} placeholder="Paste the document's text here." />
            </label>
            <div className="file-row">
              <input ref={fileRef} type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" className="vh" id="src-file" onChange={(e) => void pickFile(e.target.files?.[0])} />
              <label htmlFor="src-file" className="btn ghost small">
                <Icon name="upload" /> Read a .txt or .md file
              </label>
              <span className="fine">The text is checked for every citation, so paste the full passage, not a summary.</span>
            </div>
          </>
        ) : (
          <>
            <label className="field">
              <span>Web address</span>
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} required placeholder="https://" inputMode="url" />
            </label>
            <p className="fine">Scribe keeps the page&rsquo;s main text. Pages behind a login, PDFs and addresses on a private network can&rsquo;t be imported. The public demo limits imports per hour.</p>
          </>
        )}
        {error && (
          <p className="form-error" role="alert">
            <Icon name="alert" /> {error}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Adding…" : tab === "url" ? "Import page" : "Add source"}
          </button>
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
