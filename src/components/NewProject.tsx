"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/client";
import type { Project } from "@/lib/store";
import { Icon } from "./Icon";

export function NewProject() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open)
    return (
      <button type="button" className="btn" onClick={() => setOpen(true)}>
        <Icon name="plus" /> New project
      </button>
    );

  return (
    <form
      className="new-project"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          const p = await api<Project>("/api/projects", { method: "POST", json: { title, brief } });
          router.push(`/p/${p.id}`);
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Couldn't create the project.");
          setBusy(false);
        }
      }}
    >
      <label className="field">
        <span>What are you researching?</span>
        <input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={140} placeholder="e.g. Should our team move to a four-day week?" />
      </label>
      <label className="field">
        <span>Context (optional)</span>
        <textarea value={brief} onChange={(e) => setBrief(e.target.value)} maxLength={600} rows={2} />
      </label>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn" disabled={busy}>
          {busy ? "Creating…" : "Create project"}
        </button>
        <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
