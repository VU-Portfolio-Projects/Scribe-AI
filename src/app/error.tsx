"use client";

/** Shown when a page fails on the server, e.g. the database is unreachable. */
export default function ErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <main className="lost">
      <p className="wordmark">Scribe</p>
      <h1>Something went wrong on our side.</h1>
      <p>Your projects are safe. Try again in a moment.</p>
      <button type="button" className="btn" onClick={() => retry()}>
        Try again
      </button>
    </main>
  );
}
