# Scribe AI

A research assistant that answers only from the documents you give it. Every claim links to the exact passage it came from, every quote is checked against the source text before you see it, and when your sources disagree, Scribe shows you both sides instead of picking one.

![An answer with its source open](docs/images/answer-and-source.png)

## What it does

- **Answers only from your sources.** Add reports, articles or notes by pasting text, reading a `.txt` or `.md` file, or importing a web page. Ask a question and the answer streams in, with the steps it's taking shown as it works.
- **Cites every claim.** Each citation is a lettered chip (A, B, C… matching the source list). Click it and the source opens beside the answer with the passage highlighted and scrolled into view.
- **Checks every citation.** A quote must actually appear at the place it claims to. If it's somewhere else in the source, the citation is corrected. If it's nowhere, it's marked **not found in source** and the answer's footer says how many quotes failed. Nothing is trusted just because a model returned it.
- **Flags disagreements.** When sources give different figures for the same thing (2.1°C measured by loggers, "up to 5°C" in a newspaper; ₹1,850, ₹2,150 or ₹2,400 per roof), a **Your sources may disagree** note lists each source's figure side by side, each linking to its sentence.
- **Says when it doesn't know.** Off-topic questions get **Not in your sources**, not a guess. When a source says something *wasn't measured* ("We did not ask about electricity use"), Scribe leads with that instead of padding the answer with loosely related passages.
- **Stop at any time** (button or Esc). The partial answer is kept, marked as stopped, with **Ask again**.
- **Builds a report.** Add answers to the report, then download it as Markdown with every citation as a numbered footnote quoting the source, any disagreements listed under the answer, and a source list.

| Disagreement on cost | Honest gaps | Report |
|---|---|---|
| ![Disagreement](docs/images/disagreement.png) | ![Gaps](docs/images/honest-gaps.png) | ![Report](docs/images/report.png) |

[An exported report](docs/sample-report.md) from the sample project.

## Two modes

**Demo mode** (no API key) runs entirely offline. It doesn't write: it finds the sentences in your sources that best answer the question (BM25 over sentences, with a small list of related terms, at most two passages per source, near-duplicates removed) and quotes them verbatim, with the same citations, checks and disagreement detection. The interface says it's in demo mode on every answer.

**Claude mode** is used when `ANTHROPIC_API_KEY` is set. Sources are sent as documents with the Messages API's [citations](https://docs.claude.com/en/docs/build-with-claude/citations) enabled, so citations come back as exact character ranges in the source text. The system prompt tells Claude to answer only from the documents, say when they don't cover the question, and name which source says what when they disagree. Each citation is still verified before it's shown.

## Run it

Needs Node 22.13 or later (it uses the built-in `node:sqlite`).

```bash
npm install
npm run dev        # http://localhost:3400
```

Optional settings:

| Variable | What it does |
|---|---|
| `ANTHROPIC_API_KEY` | Turns on Claude mode. Without it, Scribe runs in demo mode. |
| `SCRIBE_MODEL` | Model for Claude mode. Default `claude-sonnet-5-5`. |
| `SCRIBE_DB` | Where the SQLite database lives. Default `data/scribe.db`. |

The first time it runs, Scribe creates a sample project, *Should Ravipur expand its cool-roof programme?*, with four sources: a council report, an NGO field survey, a newspaper article and a finance note. **Ravipur and all four documents are fictional**, written for this demo. They're written to disagree in the ways real sources do: on how much cooler homes got, and on what each roof costs.

## Tests

```bash
npm test
```

There are 44 tests:
- **Text:** sentence splitting keeps exact offsets, and doesn't break on "2.1°C", "Dr." or "₹1.29".
- **Citation checks:** correct, misplaced (repaired) and invented (flagged) quotes.
- **Figure extraction and disagreement detection** on the sample sources. Totals for different scopes aren't compared, and a ₹900 recoat isn't compared with ₹2,150 to build.
- **The demo engine:** every suggested question quotes its sources character for character; cost and cooling answers flag the disagreements; "not covered" and "wasn't measured" answers, and stopping part way through.
- **The Claude engine,** against a scripted stream: sources go as documents with citations on, and every returned citation is checked.
- **Storage:** sample seeding, source validation and duplicates, and only complete answers being pinnable.
- **The Markdown report.**
- **URL import's network guard:** private addresses, cloud metadata, `file:` links, and a redirect into a private network.

## How it's built

```
src/lib/
  text.ts           sentences with exact offsets, tokens, BM25
  verify.ts         checks a citation's quote against the source; repairs or flags it
  conflicts.ts      finds figures (°C, ₹ per X) and where sources disagree
  demo-engine.ts    offline engine: retrieve, select, quote
  claude-engine.ts  Messages API with document citations, then the same checks
  run.ts            runs an engine into an Answer with an honest status (complete, stopped, error, no answer)
  store.ts          SQLite: projects, sources, answers, report order
  report.ts         Markdown export with footnotes
  fetch-url.ts      web import with private-network protection
src/app/api/ask     streams an answer as server-sent events; Stop aborts the request and the partial answer is saved
src/components/     workspace, answer, source viewer, report, add source
```

Next.js 15 (App Router), React 19, TypeScript, zod, `node:sqlite`, `@anthropic-ai/sdk`. Type is Literata for reading and Figtree for the interface.

## Honest limits

- **Demo mode quotes, it doesn't reason.** It can't combine two passages into one sentence or answer "why". It's there so the interface can be tried without a key, and it says so.
- **Disagreement detection is a heuristic.** It compares temperatures and per-unit costs only. It pairs each source's closest figure, so it under-flags rather than over-flags, but it can still compare different things (a May peak with a concrete-roof range), which is why the note says "may disagree" and asks you to check the context.
- **Web import** keeps a page's main text with a simple extractor, not a full readability engine. PDFs and pages behind a login need to be pasted. The private-network check runs before each request and on each redirect; a production deployment should also fetch through an egress proxy, since DNS can change between the check and the fetch.
- **No accounts.** Projects are visible to anyone who can reach the server, which is fine for a local research tool and not for a shared deployment.

Read the [case study](docs/case-study.md) for the design decisions.
