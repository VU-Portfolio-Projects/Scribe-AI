# Scribe AI

A research assistant that answers only from the documents you give it. Every claim links to the exact passage it came from, every quote is checked against the source text before you see it, and when your sources disagree, Scribe shows you both sides instead of picking one.

**Live demo:** [scribe-ai-research.vercel.app](https://scribe-ai-research.vercel.app) (deploying soon). It runs in demo mode and every visitor gets a private workspace with the sample project.

![An answer with its source open](docs/images/answer-and-source.png)

## What it does

- **Answers only from your sources.** Add reports, articles or notes by pasting text, reading a `.txt` or `.md` file, or importing a web page. Ask a question and the answer streams in, with the steps it's taking shown as it works.
- **Cites every claim.** Each citation is a lettered chip (A, B, C… matching the source list). Click it and the source opens beside the answer with the passage highlighted and scrolled into view.
- **Checks every citation.** A quote must actually appear at the place it claims to. If it's somewhere else in the source, the citation is corrected. If it's nowhere, it's marked **not found in source** and the answer's footer says how many quotes failed.
- **Flags disagreements.** When sources give different figures for the same thing (2.1°C measured by loggers, "up to 5°C" in a newspaper; ₹1,850, ₹2,150 or ₹2,400 per roof), a **Your sources may disagree** note lists each source's figure side by side, each linking to its sentence.
- **Says when it doesn't know.** Off-topic questions get **Not in your sources**, not a guess. When a source says something *wasn't measured*, Scribe leads with that.
- **Stop at any time** (button or Esc). The partial answer is saved, marked as stopped, with **Ask again**.
- **Builds a report.** Add answers to the report, then download it as Markdown with every citation as a numbered footnote quoting the source. [An exported report](docs/sample-report.md).
- **Private by default.** There are no accounts. Each browser gets its own workspace, kept by a cookie, with its own copy of the sample project. Nobody else can see it, and it's deleted after 7 days without a visit.

| Disagreement on cost | Honest gaps | Dark theme |
|---|---|---|
| ![Disagreement](docs/images/disagreement.png) | ![Gaps](docs/images/honest-gaps.png) | ![Dark](docs/images/dark.png) |

On a phone, sources and the source viewer open as drawers:

![Mobile](docs/images/mobile.png)

## Two modes

**Demo mode** (no API key) runs entirely offline. It doesn't write: it finds the sentences in your sources that best answer the question (BM25 over sentences, a small list of related terms, at most two passages per source, near-duplicates removed) and quotes them verbatim, with the same citations, checks and disagreement detection. The interface says it's in demo mode on every answer. The public deployment runs in this mode.

**Claude mode** is used when `ANTHROPIC_API_KEY` is set. Sources are sent as documents with the Messages API's [citations](https://docs.claude.com/en/docs/build-with-claude/citations) enabled, so citations come back as exact character ranges in the source text. The system prompt tells Claude to answer only from the documents, say when they don't cover the question, and name which source says what when they disagree. Each citation is still verified before it's shown.

## Public demo limits

A public link needs limits so one visitor can't fill the database or spend the API budget. They are counted in Postgres and each can be changed with an environment variable (see `.env.example`):

- 20 new workspaces an hour per network; 60 demo questions an hour per workspace; 10 web imports an hour per workspace.
- In Claude mode: 15 questions an hour per workspace, 200 a day for the whole site, and at most 120,000 characters of sources per question.
- 60,000 characters a source, 12 sources a project, 20 projects a workspace.

Web import refuses private and internal addresses, checks every redirect, refuses at connection time too (so DNS rebinding doesn't get through), stops downloading at 2 MB and gives up after 8 seconds.

## Run it locally

Needs Node 22 or later and Docker.

```bash
docker run -d --name scribe-pg -e POSTGRES_PASSWORD=local -e POSTGRES_DB=scribe -p 127.0.0.1:5447:5432 postgres:17-alpine
cp .env.example .env.development.local     # and .env.production.local for `next start`
npm install
npm run db:migrate                         # with DATABASE_URL set, e.g. via the env file
npm run dev                                # http://localhost:3400
```

| Variable | What it does |
|---|---|
| `DATABASE_URL` | Postgres connection string. Neon (pooled) in production, the Docker database locally. |
| `ANTHROPIC_API_KEY` | Turns on Claude mode. Without it, Scribe runs in demo mode. |
| `SCRIBE_MODEL` | Model for Claude mode. Default `claude-sonnet-5-5`. |
| `SCRIBE_LIMIT_*`, `SCRIBE_CLAUDE_MAX_CHARS` | The demo limits above. |

The sample project, *Should Ravipur expand its cool-roof programme?*, has four sources: a council report, an NGO field survey, a newspaper article and a finance note. **Ravipur and all four documents are fictional**, written to disagree in the ways real sources do: on how much cooler homes got, and on what each roof costs.

## Tests

```bash
npm run lint && npm run typecheck && npm test     # 60 unit tests
npm run build && npm run test:e2e                 # 13 browser tests against the production build
```

- **Unit (Vitest, 60):** sentence offsets, citation checks (correct, misplaced, invented), figure extraction and disagreement detection, both engines (the Claude engine against a scripted stream), storage on in-memory Postgres (PGlite) running the real migrations, workspace isolation, source and project caps under concurrent requests, rate limits (windows, concurrency, cleanup), idle-workspace cleanup, the SSE stream saving a stopped answer when the request aborts or the reader goes away, the Markdown report, and URL import's network guard (private addresses, redirects, DNS rebinding, the 2 MB cap).
- **Browser (Playwright, 13):** asking a suggested question, opening a citation, Esc returning focus, adding to the report and downloading it; Stop saving a partial answer that survives a reload; "Not in your sources"; adding and removing a pasted source; a private web address being refused; two browsers not seeing each other's projects; oversized input being refused; a check that fails if the production build renders unstyled, and that the dark theme applies; screenshots at 360px and 1440px in light and dark.

## How it's built

```
src/proxy.ts        gives each browser a workspace cookie
src/db/             Drizzle schema and the pg pool
src/lib/
  text.ts           sentences with exact offsets, tokens, BM25
  verify.ts         checks a citation's quote against the source; repairs or flags it
  conflicts.ts      finds figures (°C, ₹ per X) and where sources disagree
  demo-engine.ts    offline engine: retrieve, select, quote
  claude-engine.ts  Messages API with document citations, then the same checks
  run.ts            runs an engine into an Answer with an honest status
  ask-stream.ts     streams an answer as server-sent events; Stop saves the partial answer
  store.ts          Postgres: workspaces, projects, sources, answers, report order
  limits.ts         per-workspace, per-network and site-wide limits
  report.ts         Markdown export with footnotes
  fetch-url.ts      web import with private-network protection
drizzle/            SQL migrations
```

Next.js 16 (App Router), React 19, TypeScript, zod, Drizzle with `pg`, `@anthropic-ai/sdk`. Hosted on Vercel (region `sin1`) with Neon Postgres in Singapore; a daily Vercel schedule deletes idle workspaces. Type is Literata for reading and Figtree for the interface.

## Honest limits

- **Demo mode quotes, it doesn't reason.** It can't combine two passages into one sentence or answer "why", and its keyword matching misses some phrasings ("visited" won't match "visitors"). It's there so the interface can be tried without a key, and it says so.
- **Disagreement detection is a heuristic.** It compares temperatures and per-unit costs only, pairs each source's closest figure, and can still compare different things, which is why the note says "may disagree".
- **Web import** keeps a page's main text with a simple extractor, not a full readability engine. PDFs and pages behind a login need to be pasted.
- **No accounts.** A workspace lives in one browser. Clearing cookies or switching browsers starts a new one, and there is no way to share a project.

Read the [case study](docs/case-study.md) for the design decisions and the [design proposal](docs/design-proposal.md) for the move to Vercel.
