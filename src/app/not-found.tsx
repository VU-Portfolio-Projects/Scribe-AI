import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <p className="wordmark">Scribe</p>
      <h1>That project isn&rsquo;t here.</h1>
      <p>It may have been deleted, the link may be incomplete, or it belongs to another browser: projects are private to the browser that made them.</p>
      <Link href="/" className="btn">
        See your projects
      </Link>
    </main>
  );
}
