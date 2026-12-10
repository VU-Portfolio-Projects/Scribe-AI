/** Shown instead of a page when this network has started too many new workspaces in the last hour. */
export function Limited({ message }: { message: string }) {
  return (
    <main className="lost">
      <p className="wordmark">Scribe</p>
      <h1>Too many new visits from your network.</h1>
      <p>{message}</p>
      <p className="fine">The public demo limits how many new workspaces one network can start, so it stays up for everyone. If you have used Scribe here before, allow cookies for this site and your workspace comes back.</p>
    </main>
  );
}
