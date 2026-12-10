# Scribe AI: design proposal and Vercel plan

Written for the owner before the deploy (11 December 2026). Everything under *Proposed design* and *Hosting on Vercel* has been built; the last section lists what you still decide.

## Where it stands

Scribe is a research assistant that answers only from the documents you give it, cites every claim with a lettered chip, checks each quote against the source text, and flags when sources disagree. It has an offline demo mode (sentence retrieval with BM25, quotes only) and a Claude mode when `ANTHROPIC_API_KEY` is set (Messages API document citations, then the same checks).

**What works well (kept as is)**

- The core idea is sound and tested: 44 unit tests covered sentence offsets, citation repair, disagreement detection, both engines and the report export. Every demo answer quotes its sources character for character.
- The visual identity is distinctive and purposeful: Literata for content, Figtree for the interface, highlighter yellow only for evidence, violet only for disagreement, green for "checked". The 1440px workspace and the 360px answer screens read well.
- Honest states: "Not in your sources", "wasn't measured", stopped answers that can't go in the report.

**What was weak (with evidence)**

| Area | Finding |
|---|---|
| Hosting | Storage was `node:sqlite` in `data/scribe.db`. A Vercel function's file system is read-only and per instance, so nothing would persist. |
| Privacy | `store.ts` had no notion of an owner: `listProjects` returned every project in the database. On a public URL every visitor would see, edit and delete everyone else's projects. The README admitted this ("No accounts"). |
| Abuse | Nothing limited questions, imports or writes. In Claude mode a script could spend the owner's API budget without limit (12 sources x 60,000 characters is about 180,000 input tokens per question). URL import read the whole body with `res.text()` before checking its 2 MB cap. |
| SSRF | The private-network check ran before each fetch and each redirect, but the README noted DNS could change between the check and the connection (DNS rebinding). |
| Streaming on Vercel | The ask route relied on `req.signal` alone. On Vercel a client disconnect only reaches a function that opts in to cancellation, and work after the response ends is not guaranteed to finish, so a stopped answer could be lost or saved as complete. |
| Accessibility | Below 1180px the source viewer, report and add-source panels slid over the page with no scrim, no Esc to close and no focus management: keyboard and screen reader users stayed behind the panel. The add-source "tabs" had `role="tab"` but no tabpanel or arrow keys. Muted text (`#6b7773` on `#f3f5f3`) was 4.25:1, under the 4.5:1 AA minimum. No skip link. |
| Visual | No dark theme, for an app whose job is long reading. |
| Mobile | The project title disappeared entirely below 860px; there was no way to delete a project from the UI at any width. |
| Engineering | No lint, no browser tests, no check that the production build is styled. |

## Proposed design

### Direction: the reading room, lit two ways

Keep what makes Scribe recognisable and make it work for long sessions and for strangers on a public link.

- **Type:** unchanged pairing. Literata (variable, optical sizes) for questions, answers, quotes and sources; Figtree for every control. The split tells you at a glance what is content and what is tool.
- **Colour, light ("paper"):** page `#f3f5f3`, paper `#fff`, ink `#0e1a17`, green `#11604c` for checked/actions, violet `#5b3fa0` for disagreement, highlighter `#ffe45c` for evidence only. Muted text darkened to `#5d6965` (4.9:1 on the page).
- **Colour, dark ("lamplight", follows the system setting):** page `#121513`, paper `#1a1e1b`, ink `#e9eee9`, green `#63c9a6` with near-black text on green buttons (8.5:1), violet `#b9a4f4`, highlighter `#f5d94a` with dark text on it (13:1). Display-type highlighter stripes become a low underline in dark so light letters never sit on yellow. All pairs checked at 6.6:1 or better.
- **Layout:** home is a hero with a live "specimen" of a cited answer, then *Your projects*. The workspace is three columns at 1180px and up (sources, conversation, panel), two below that with the panel as an overlay, one on phones with sources and panels as drawers.
- **Motion:** panels slide in over 180ms; a cited passage pulses its highlight once when the source opens so the eye finds it. Everything respects `prefers-reduced-motion`.

### Key screens and flows

1. **Home.** "Your projects" with a plain privacy line: *Private to this browser. There are no accounts: a cookie keeps your workspace, and it's deleted after 7 days without a visit.* Each project row has a delete button with an inline confirm. *Start over with just the sample project* resets the workspace.
2. **Workspace.** Suggested questions, the streaming answer with steps, lettered citation chips, the violet disagreement note, and the footer that says how many quotes were checked. On phones the project title now appears above the conversation, and the sample project carries a *Fictional sources* tag in the top bar.
3. **Panels (source, report, add source).** Opening one moves focus to its heading; Esc closes it (after stopping an answer if one is streaming) and returns focus to the button or citation that opened it. Below 1180px a scrim covers the page and closes the panel on click.
4. **Add source.** A real tablist (arrow keys, Home/End, tabpanel). The web-page tab says plainly that pages behind a login, PDFs and private addresses can't be imported and that imports are limited per hour.
5. **Limits.** When a limit is reached the API answers 429 with a sentence that says which limit and how long to wait ("You've reached the demo's limit on questions (60 an hour). Try again in 12 minutes."), shown in the composer's notice. A network that starts too many new workspaces gets a short page explaining why instead of a crash.
6. **Errors.** A root `error.tsx` ("Something went wrong on our side. Your projects are safe.") with *Try again*; the not-found page now explains that projects belong to the browser that made them.

### Per-visitor isolation and abuse limits

- **Workspace per browser.** `src/proxy.ts` gives each browser a random 128-bit id in an http-only, SameSite=Lax cookie (`scribe_ws`, 30 days, refreshed on page loads). It passes the id to the app in a request header that it always overwrites, so a client can't pick a workspace by header. Every store function takes the workspace id; a project, source or answer from another workspace answers 404. A new workspace gets its own copy of the sample project.
- **Cleanup.** A daily Vercel schedule (03:00 India time) deletes workspaces not opened for 7 days, with everything in them, and expired rate-limit counters.
- **Limits** (fixed one-hour windows in a Postgres table, one atomic upsert per check, so they hold across instances without another service; each is an environment variable):

| What | Per workspace | Per network (hashed IP) | Whole site |
|---|---|---|---|
| New workspaces | | 20 an hour | |
| Demo questions | 60 an hour | 120 an hour | |
| Claude questions | 15 an hour | 30 an hour | 200 a day |
| Web imports | 10 an hour | 20 an hour | |
| Other writes | 120 an hour | | |

- **Size caps:** 60,000 characters a source, 12 sources a project, 20 projects a workspace, 100 answers a project, 500 characters a question. In Claude mode a question is refused if all its sources together pass 120,000 characters (about 30,000 tokens), and the request uses `max_tokens: 4096` with low effort.
- **URL import:** the existing checks stay (http/https only, no credentials in the URL, every resolved address checked, every redirect re-checked, 8-second timeout). Added: the download stops as soon as it passes 2 MB, and the connection goes through an agent whose own DNS lookup refuses private addresses, which closes the DNS rebinding gap.

## Hosting on Vercel

| Before | After |
|---|---|
| `node:sqlite` file | Neon Postgres (`scribe-ai-db`, Singapore) through `pg` and Drizzle; one small pool per instance with `attachDatabasePool`. Schema and migrations in `drizzle/`, applied with `npm run db:migrate`. Unit tests run the same migrations on in-memory PGlite. |
| Next.js 15 | Next.js 16.5 (React 19.3), `middleware` renamed to `proxy`, webpack production build as in the other portfolio apps. Cache Components left off: every page reads per-browser data. |
| SSE answer stream | Still SSE, on the Node.js runtime with `maxDuration` 90s. The ask function has `supportsCancellation` in `vercel.json`, so Stop reaches it as `req.signal`; the stream's `cancel()` and a failed write also stop the engine. Saving runs inside `after()`, so the partial answer is stored even after the client has gone. The browser then fetches it by id. |
| No schedule | `cleanup` schedule in `vercel.json` (private function target, `schedule/v1beta` trigger). |
| Region | `sin1`, next to the Neon database. |

Nothing in Scribe needs more than Vercel Hobby: answers finish well within the function limit and the database is the only stateful piece.

## Out of scope

- Accounts, sharing a project with someone else, or moving a workspace between browsers.
- PDF import with page numbers, and claim-level citations (both listed in the case study as next steps).
- A shared rate-limit store such as Redis: Postgres counters are enough at demo traffic.
- An explicit theme switch; the theme follows the system setting.

## Decisions for the owner

1. **Demo mode or Claude mode in production.** Assumed: demo mode (no `ANTHROPIC_API_KEY`), as instructed. To turn Claude on later, add the key with `npx vercel env add ANTHROPIC_API_KEY production` and redeploy; the limits above then cap spend at roughly 200 questions a day.
2. **Model for Claude mode.** Assumed: `claude-sonnet-5-5` (the current Sonnet, unchanged from before), set with `SCRIBE_MODEL`. Server-side refusal fallbacks are not enabled because they need the beta Messages endpoint; a refusal is shown as "Claude declined to answer this question".
3. **Limits.** Assumed the numbers in the table. They are environment variables, so they can change without a code change.
4. **Workspace lifetime.** Assumed 7 days without a visit before deletion.
5. **Vercel Firewall rate limiting.** Not configured (it is a project setting). The in-app limits are enough for a demo; a firewall rule in front of `/api/ask` would add protection against floods.

## Deploy steps

1. `npx vercel env pull .env.local --yes` (writes the Neon variables; never printed or committed).
2. Migrate Neon once: `node --env-file=.env.local node_modules/drizzle-kit/bin.cjs migrate`.
3. Local checks first: `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, `npm run test:e2e` (against `next start` and the local Docker Postgres `scribe-pg` on port 5447).
4. `npx vercel deploy --prod` once.
5. `npx vercel domains add scribe-ai-research.vercel.app scribe-ai`.
6. `npm run test:live` (the browser suite against the production URL). Check there is no `-git-main-` domain on the project.

**Status, 11 December 2026:** steps 1 to 4 and 6 are done. Neon is migrated, the production deployment is live at the project's default address (`scribe-ai-sooty.vercel.app`) in demo mode, and the 13 browser tests pass against it, including Stop saving a partial answer on Vercel Functions. Step 5 (attaching `scribe-ai-research.vercel.app`) is left to the coordinator. The project is not connected to Git.
