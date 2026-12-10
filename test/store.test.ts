import { describe, expect, it } from "vitest";
import { addSource, cleanup, createProject, createWorkspace, deleteAnswer, getAnswer, getProject, listAnswers, listProjects, listSources, MAX_PROJECTS, MAX_SOURCES, removeSource, reportAnswers, resetWorkspace, saveAnswer, setPinned, StoreError, touchWorkspace } from "../src/lib/store";
import { reportMarkdown } from "../src/lib/report";
import { guardedLookup, htmlToText, importUrl, isPrivateAddress, ImportError, readCapped } from "../src/lib/fetch-url";
import type { Answer } from "../src/lib/types";
import { testDb } from "./helpers/db";

const para = "This is a perfectly ordinary paragraph of source material that is long enough to be accepted by the store.";
const WS = "wsAAAAAAAAAAAAAAAAAAAA";
const OTHER = "wsBBBBBBBBBBBBBBBBBBBB";
const mk = (id: string, projectId: string, status: Answer["status"], t: string): Answer => ({ id, projectId, question: `Q ${id}`, mode: "demo", status, blocks: [{ text: "x", citations: [], kind: "prose" }], disagreements: [], createdAt: t });

describe("store", () => {
  it("gives a new workspace its own sample project, once", async () => {
    const d = await testDb();
    expect(await touchWorkspace(d, WS)).toBe(false);
    await createWorkspace(d, WS);
    await createWorkspace(d, WS);
    expect(await touchWorkspace(d, WS)).toBe(true);
    const ps = await listProjects(d, WS);
    expect(ps).toHaveLength(1);
    expect(ps[0]).toMatchObject({ sample: true, sourceCount: 4 });
    // Sources keep the order they were added in.
    expect((await listSources(d, WS, ps[0]!.id)).map((s) => s.title)[0]).toMatch(/Year One/);
  });

  it("validates sources and refuses duplicates", async () => {
    const d = await testDb();
    await createWorkspace(d, WS);
    const p = await createProject(d, WS, { title: "Test" });
    await expect(addSource(d, WS, p.id, { title: "x", text: "too short" })).rejects.toThrow(/too short/);
    await addSource(d, WS, p.id, { title: "One", text: para });
    await expect(addSource(d, WS, p.id, { title: "Again", text: `  ${para}\r\n` })).rejects.toThrow(StoreError);
    expect(await listSources(d, WS, p.id)).toHaveLength(1);
  });

  it("caps sources per project, even when adds arrive together", async () => {
    const d = await testDb();
    await createWorkspace(d, WS);
    const p = await createProject(d, WS, { title: "Full" });
    const adds = Array.from({ length: MAX_SOURCES + 3 }, (_, i) => addSource(d, WS, p.id, { title: `S${i}`, text: `${i} ${para}` }));
    const results = await Promise.allSettled(adds);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(MAX_SOURCES);
    expect(await listSources(d, WS, p.id)).toHaveLength(MAX_SOURCES);
  });

  it("caps projects per workspace", async () => {
    const d = await testDb();
    await createWorkspace(d, WS);
    for (let i = 1; i < MAX_PROJECTS; i++) await createProject(d, WS, { title: `P${i}` });
    await expect(createProject(d, WS, { title: "One too many" })).rejects.toThrow(/up to/);
  });

  it("only pins complete answers, and the report keeps pin order", async () => {
    const d = await testDb();
    await createWorkspace(d, WS);
    const [p] = await listProjects(d, WS);
    await saveAnswer(d, mk("a", p!.id, "complete", "2026-01-01T00:00:00Z"));
    await saveAnswer(d, mk("b", p!.id, "complete", "2026-01-01T00:01:00Z"));
    await saveAnswer(d, mk("c", p!.id, "stopped", "2026-01-01T00:02:00Z"));
    await setPinned(d, WS, "b", true, new Date("2026-01-02T00:00:00Z"));
    await setPinned(d, WS, "a", true, new Date("2026-01-03T00:00:00Z"));
    await expect(setPinned(d, WS, "c", true)).rejects.toThrow(/complete answers/);
    expect((await reportAnswers(d, WS, p!.id)).map((a) => a.id)).toEqual(["b", "a"]);
    expect((await listAnswers(d, WS, p!.id)).map((a) => a.id)).toEqual(["a", "b", "c"]);
  });
});

describe("workspaces", () => {
  it("keep each browser's projects, sources and answers private", async () => {
    const d = await testDb();
    await createWorkspace(d, WS);
    await createWorkspace(d, OTHER);
    const [mine] = await listProjects(d, WS);
    const [theirs] = await listProjects(d, OTHER);
    expect(mine!.id).not.toBe(theirs!.id);
    const src = (await listSources(d, WS, mine!.id))[0]!;
    await saveAnswer(d, mk("ans", mine!.id, "complete", "2026-01-01T00:00:00Z"));

    // The other workspace can't read, change or delete any of it, even knowing the ids.
    await expect(getProject(d, OTHER, mine!.id)).rejects.toMatchObject({ status: 404 });
    await expect(listSources(d, OTHER, mine!.id)).rejects.toMatchObject({ status: 404 });
    await expect(addSource(d, OTHER, mine!.id, { title: "x", text: para })).rejects.toMatchObject({ status: 404 });
    await expect(removeSource(d, OTHER, src.id)).rejects.toMatchObject({ status: 404 });
    await expect(getAnswer(d, OTHER, "ans")).rejects.toMatchObject({ status: 404 });
    await expect(setPinned(d, OTHER, "ans", true)).rejects.toMatchObject({ status: 404 });
    await deleteAnswer(d, OTHER, "ans");
    expect(await getAnswer(d, WS, "ans")).toMatchObject({ id: "ans" });
    expect((await listProjects(d, OTHER)).map((p) => p.id)).toEqual([theirs!.id]);
  });

  it("reset gives back a fresh sample and nothing else", async () => {
    const d = await testDb();
    await createWorkspace(d, WS);
    await createProject(d, WS, { title: "Mine" });
    await resetWorkspace(d, WS);
    const ps = await listProjects(d, WS);
    expect(ps).toHaveLength(1);
    expect(ps[0]!.sample).toBe(true);
  });

  it("cleanup removes workspaces idle for a week, with everything in them", async () => {
    const d = await testDb();
    const old = new Date("2026-01-01T00:00:00Z");
    await createWorkspace(d, WS, old);
    await createWorkspace(d, OTHER, new Date("2026-01-07T00:00:00Z"));
    const r = await cleanup(d, new Date("2026-01-09T00:00:00Z"));
    expect(r.workspaces).toBe(1);
    expect(await listProjects(d, WS)).toHaveLength(0);
    expect(await listProjects(d, OTHER)).toHaveLength(1);
  });
});

describe("report", () => {
  it("writes footnotes that quote the source, reusing a note for the same passage", () => {
    const src = { id: "s1", projectId: "p", title: "Year One Report", kind: "Report", author: "Climate Cell", date: "2026", url: null, text: "", addedAt: "" };
    const c = { sourceId: "s1", sourceTitle: "Year One Report", start: 0, end: 10, quote: "2.1°C lower", verified: true };
    const a: Answer = { id: "a", projectId: "p", question: "How much cooler?", mode: "demo", status: "complete", createdAt: "", blocks: [{ text: "About two degrees.", citations: [c], kind: "prose" }, { text: "2.1°C lower", citations: [c], kind: "finding" }], disagreements: [] };
    const md = reportMarkdown("Cool roofs", [a], [src]);
    expect(md).toContain("## How much cooler?");
    expect(md).toContain("About two degrees.[^1]");
    expect(md).toContain("> 2.1°C lower[^1]");
    expect(md.match(/\[\^1\]:/g)).toHaveLength(1);
    expect(md).toContain('[^1]: Year One Report: "2.1°C lower"');
    expect(md).toContain("- **Year One Report**, Report, Climate Cell, 2026");
  });

  it("flags citations to a removed source", () => {
    const c = { sourceId: "gone", sourceTitle: "Old notes", start: 0, end: 5, quote: "hello", verified: true };
    const a: Answer = { id: "a", projectId: "p", question: "Q", mode: "demo", status: "complete", createdAt: "", blocks: [{ text: "Hi", citations: [c] }], disagreements: [] };
    expect(reportMarkdown("T", [a], [])).toContain("(source since removed)");
  });
});

describe("URL import", () => {
  it("recognises private and internal addresses", () => {
    for (const ip of ["127.0.0.1", "10.2.3.4", "172.20.0.1", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1", "0.0.0.0"]) expect(isPrivateAddress(ip), ip).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1111"]) expect(isPrivateAddress(ip), ip).toBe(false);
  });

  it("refuses internal addresses and non-web schemes before fetching", async () => {
    const never = (() => {
      throw new Error("should not fetch");
    }) as unknown as typeof fetch;
    await expect(importUrl("http://169.254.169.254/latest/meta-data", never)).rejects.toThrow(/private network/);
    await expect(importUrl("http://localhost:3400/", never)).rejects.toThrow(ImportError);
    await expect(importUrl("file:///etc/passwd", never)).rejects.toThrow(/http and https/);
  });

  it("refuses a redirect into the private network", async () => {
    const redirect = (async () => new Response(null, { status: 302, headers: { location: "http://127.0.0.1/admin" } })) as typeof fetch;
    await expect(importUrl("http://8.8.8.8/", redirect)).rejects.toThrow(/private network/);
  });

  it("extracts the article text and title from HTML", () => {
    const { title, text } = htmlToText(`<html><head><title>Roofs &amp; heat</title><script>x()</script></head><body><nav>Menu</nav><article><h1>Cool roofs</h1><p>First   para.</p><p>Second &ldquo;quoted&rdquo;.</p></article><footer>©</footer></body></html>`);
    expect(title).toBe("Roofs & heat");
    expect(text).toBe('Cool roofs\n\nFirst para.\n\nSecond "quoted".');
  });

  it("stops downloading a page once it passes the size cap", async () => {
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(c) {
        pulled++;
        c.enqueue(new Uint8Array(64 * 1024));
      },
    });
    await expect(readCapped(new Response(endless), 200_000)).rejects.toThrow(/too large/);
    expect(pulled).toBeLessThan(10);
    await expect(readCapped(new Response("x", { headers: { "content-length": "9999999" } }), 200_000)).rejects.toThrow(/too large/);
    expect(await readCapped(new Response("hello"), 200_000)).toBe("hello");
  });

  it("refuses to connect to a private address at connection time (DNS rebinding)", async () => {
    const err = await new Promise<NodeJS.ErrnoException | null>((resolve) => guardedLookup("localhost", {}, (e) => resolve(e)));
    expect(err?.code).toBe("EPRIVATE");
  });
});
