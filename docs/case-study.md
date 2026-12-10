# Scribe AI: answers you can check

**Role:** product designer and engineer. **Platform:** web. **Stack:** Next.js 16, React, TypeScript, Postgres (Neon) on Vercel, the Claude API.

## The problem

An AI research assistant is only useful if you can trust it, and you can only trust it if you can check it. Most assistants fail a researcher in three quiet ways:

1. **Citations that don't hold up.** A footnote points at a document, but the sentence it supports isn't in it, or is there but says something weaker.
2. **Smoothed-over disagreement.** One report measured 2.1°C, a newspaper said "up to 5°C". The assistant writes "homes were 2–5°C cooler" and the most important fact, that the sources disagree, is gone.
3. **Confident filler.** Asked something the sources don't cover, it answers anyway from general knowledge, in the same voice as everything else.

The person I designed for is a policy researcher preparing a briefing for a council: a few reports, a news article, a budget note. They need answers fast, and they'll be asked "where does that number come from?".

## The sample project

To show the problems, the demo needs sources that disagree in realistic ways. I wrote four fictional documents about a cool-roof pilot in a fictional city, Ravipur:

- A council report: loggers measured 2.1°C cooler on average, 2.6°C in May, ₹1,850 per roof.
- An NGO survey: handheld readings up to 4.5°C under tin roofs, and tenants shut out.
- A newspaper: residents say "up to 5°C", and a councillor estimates ₹2,400 a roof.
- A finance note: ₹2,150 a roof at scale, plus ₹900 to recoat every three years.

Every figure is internally consistent (1,200 roofs × ₹1,850 = ₹22.2 lakh), so the disagreements are about method and scope, as they are in real research, not arithmetic errors. The interface labels the project as having fictional sources.

## Decisions

### A citation is a claim, so check it

Every citation carries a quote and a character range. Before anything is shown, `verifyCitation` checks that the quote really is at that range of the source (ignoring whitespace, curly quotes and case). If the quote is elsewhere in the source, the citation is repaired to point there. If it isn't in the source at all, the citation is marked **not found in source**, drawn with a dashed outline, and the footer says "1 of 4 quotes couldn't be found in the source".

With Claude, citations come from the API's document citations feature, so they're exact ranges by design and should always pass. The check still runs: it costs microseconds, and the interface shouldn't depend on the model being right.

![Answer with the source open](images/answer-and-source.png)

### Lettered sources, not footnote numbers

Sources get letters (A–L) in the sidebar, and every citation chip shows the letter. After two questions you know that C is the newspaper. You can see at a glance that an answer leans on one source, or that a strong claim rests only on C. Numbered footnotes ([1], [2]…) carry no meaning between answers. The Markdown export does use numbered footnotes, because that's what documents expect.

### The source opens beside the answer

Clicking a citation opens the whole source in a side panel with the passage highlighted and scrolled into view, so you read the claim in context. "Up to 5°C" means something different once you see that it comes from what residents told a reporter.

### Disagreement gets its own note, in its own colour

When sources give different figures for the same thing, a violet **Your sources may disagree** note sits under the answer. It lists each source's figure in large type, each linked to its sentence. Violet was chosen because it isn't amber (warning) or red (error): a disagreement isn't a fault in the answer, it's a finding.

The hard part was not flagging things that aren't disagreements:

- **Totals depend on scope.** ₹4.8 crore (20,000 homes) and ₹1.29 crore (6,000 homes) aren't in conflict. Only per-unit money is compared.
- **A source can give several figures for different things.** The finance note gives ₹2,150 to build and ₹900 to recoat. My first version reported "₹900 to ₹2,400 per roof", which was wrong and would have misled a reader. Now each source contributes only the figure closest to the other sources' figures. That's the most charitable pairing, so if it still differs by more than 20%, the disagreement is real.

![Disagreement on cost per roof](images/disagreement.png)

It's still a heuristic. It can compare a May peak (2.6°C) with a concrete-roof range (1–2°C). So the wording is "may disagree", with "check the context: they may be measuring different things".

### "Not in your sources" is an answer

There are three honest outcomes besides a normal answer, and each looks different:

- **Not covered.** A grey note: *Not in your sources. I'd rather say so than guess.* There are no citations and nothing to add to the report.
- **Not measured.** Asked whether coated homes saved on electricity, the first version of the demo engine found "We did not ask about electricity use" and then padded the answer with three passages about homes feeling cooler, because they shared the word "homes". Now each passage must mention the question's most specific term, and statements that something wasn't measured lead: *Your sources don't answer this directly. Here's where one says it wasn't looked at.*
- **Indirect evidence.** For "did it reduce illness?", the answer leads with *Your sources say this wasn't measured directly*, then the two statements saying so, then the health-centre records with their caveat.

![Not measured, and not covered](images/honest-gaps.png)

### Stop means stop, and partial means partial

Answers stream as server-sent events. You can see the steps (reading sources, finding passages, checking agreement) and then the text. **Stop** (or Esc) aborts the request. The server's engine sees the abort signal and ends, and whatever was written is saved with status *stopped*, shown as *Stopped before the end. What's above is partial*, with **Ask again**. A stopped answer can't be added to the report, so an unfinished answer can't end up in a briefing by accident.

### Demo mode that's honest about what it is

Without an API key, the app still works end to end: retrieval, quoting, verification, disagreement detection, reports. But it doesn't pretend to write. It quotes, it says *Demo mode: quoted, not written* on every answer, and a note explains what an API key adds. Showing it off without a key is important for a portfolio piece, and a demo that pretended to be smarter than it is would undercut the whole point of the product.

### Reading and interface type are separate

Answers, quotes and sources are set in Literata, a typeface designed for long reading on screens. Everything you click is set in Figtree. The split shows at a glance what is content and what is tool. The highlighter yellow (#FFE45C) is used only for cited passages and the report count, so yellow always means "this is the evidence".

### A dark theme for long reading

The highlighter rule carries into the dark theme, which follows the system setting. Evidence stays yellow with dark text on it; the stripes behind display type become a low underline so light letters never sit on yellow. Every colour pair is at least 6.6:1 in dark and 4.5:1 in light.

![Dark theme](images/dark.png)

### Making it safe to put on a public link

The first version stored everything in one SQLite file and had no owner on any row, which is fine on a laptop and wrong on the internet: every visitor would have seen and edited everyone's projects. Moving to Vercel meant Postgres anyway, so I made ownership part of the data model.

- **A workspace per browser, no accounts.** A random id in an http-only cookie names the workspace, and every query is scoped to it. Another browser asking for your project by id gets a 404, the same as a project that doesn't exist. Each new workspace gets its own copy of the sample, and a daily schedule deletes workspaces nobody has opened for a week.
- **Limits that say what happened.** Questions, imports, writes and new workspaces are counted per workspace and per network in Postgres, with one atomic upsert per check so they hold across server instances. Claude mode adds a site-wide daily cap and refuses questions whose sources would cost too much to send. When a limit is reached the message names it and says how long to wait.
- **Stop still means stop on serverless.** The answer streams as server-sent events from a Vercel Function. A disconnect reaches the function as a cancelled request (opted in per route) or a cancelled stream, either of which stops the engine, and the save runs after the response so the partial answer isn't lost. Unit tests cover both paths.
- **The import guard closes its known gap.** Web import already refused private addresses after DNS and on every redirect. It now also refuses them at connection time, so a name that changes its answer between the check and the fetch doesn't get through, and it stops reading at 2 MB instead of downloading first and checking after.

### Panels you can leave with the keyboard

On narrower screens the source viewer, report and add-source panels cover the conversation. They now take focus when they open, close on Esc (after Esc stops a running answer) and hand focus back to the citation or button that opened them.

## What I'd do next

- **Claims, not just passages.** Show which sentence of a written answer each citation supports, and mark sentences that have no citation.
- **Contradiction beyond numbers.** Use the model to compare conclusions ("recommends extending" vs "evidence is weak"), shown in the same disagreement note.
- **PDF import** that keeps page numbers, so citations can say "p. 14".

## Results

- Every quote in every demo answer is the source's text, character for character, which is tested for every suggested question.
- 60 unit tests and 13 browser tests, including the Claude path against a scripted stream with a misplaced and an invented citation, workspace isolation, the rate limits under concurrency, and Stop saving a partial answer.
- Works with a keyboard (Enter to ask, Esc to stop or close a panel), announces when answers are ready, has light and dark themes, and works on a phone, with sources and the source viewer as drawers.
