"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/client";
import { Icon } from "./Icon";

/** Delete a project from the home list, with an inline confirm. */
export function ProjectActions({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!confirm)
    return (
      <button type="button" className="icon-btn subtle project-del" onClick={() => setConfirm(true)} aria-label={`Delete “${title}”`} title="Delete project">
        <Icon name="trash" size={17} />
      </button>
    );
  return (
    <span className="confirm project-confirm" role="group" aria-label={`Delete “${title}”?`}>
      <span className="fine">{error ?? "Delete it and its answers?"}</span>
      <button
        type="button"
        className="link bad"
        disabled={busy}
        autoFocus
        onClick={async () => {
          setBusy(true);
          try {
            await api(`/api/projects/${id}`, { method: "DELETE" });
            router.refresh();
          } catch (e) {
            setError(e instanceof ApiError ? e.message : "Couldn't delete it.");
            setBusy(false);
          }
        }}
      >
        Delete
      </button>
      <button type="button" className="link" onClick={() => setConfirm(false)}>
        Keep
      </button>
    </span>
  );
}

/** Start the whole workspace over: every project goes and the sample comes back. */
export function ResetWorkspace() {
  const router = useRouter();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="reset">
      {!confirm ? (
        <button type="button" className="link quiet" onClick={() => setConfirm(true)}>
          Start over with just the sample project
        </button>
      ) : (
        <p className="confirm" role="group" aria-label="Start over?">
          <span>This deletes every project in this browser&rsquo;s workspace.</span>
          <button
            type="button"
            className="link bad"
            disabled={busy}
            autoFocus
            onClick={async () => {
              setBusy(true);
              await api("/api/workspace", { method: "DELETE" }).catch(() => null);
              setConfirm(false);
              setBusy(false);
              router.refresh();
            }}
          >
            Start over
          </button>
          <button type="button" className="link" onClick={() => setConfirm(false)}>
            Cancel
          </button>
        </p>
      )}
    </div>
  );
}
