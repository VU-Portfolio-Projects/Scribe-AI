import Link from "next/link";

export default function NotFound() {
  return (
    <main className="lost">
      <p className="wordmark">Scribe</p>
      <h1>That project isn&rsquo;t here.</h1>
      <p>It may have been deleted, or the link is incomplete.</p>
      <Link href="/" className="btn">
        See all projects
      </Link>
    </main>
  );
}
