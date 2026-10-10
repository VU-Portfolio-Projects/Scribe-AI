import { describe, expect, it } from "vitest";
import { addSource, createProject, createSampleProject, ensureSample, listProjects, listSources, openDb, removeSource, reportAnswers, saveAnswer, setPinned, StoreError } from "../src/lib/store";
import { reportMarkdown } from "../src/lib/report";
import { htmlToText, importUrl, isPrivateAddress, ImportError } from "../src/lib/fetch-url";
import type { Answer } from "../src/lib/types";

const para = "This is a perfectly ordinary paragraph of source material that is long enough to be accepted by the store.";

describe("store", () => {
  it("seeds the sample project once", () => {
    const d = openDb(":memory:");
    ensureSample(d);
    ensureSample(d);
    const ps = listProjects(d);
    expect(ps).toHaveLength(1);
    expect(ps[0]).toMatchObject({ sample: true, sourceCount: 4 });
  });

  it("validates sources and refuses duplicates", () => {
    const d = openDb(":memory:");
    const p = createProject(d, { title: "Test" });
    expect(() => addSource(d, p.id, { title: "x", text: "too short" })).toThrow(/too short/);
    addSource(d, p.id, { title: "One", text: para });
    expect(() => addSource(d, p.id, { title: "Again", text: `  ${para}\r\n` })).toThrow(StoreError);
    expect(listSources(d, p.id)).toHaveLength(1);
  });

  it("only pins complete answers, and the report keeps pin order", () => {
    const d = openDb(":memory:");
    const p = createSampleProject(d);
    const mk = (id: string, status: Answer["status"], t: string): Answer => ({ id, projectId: p.id, question: `Q ${id}`, mode: "demo", status, blocks: [{ text: "x", citations: [], kind: "prose" }], disagreements: [], createdAt: t });
    saveAnswer(d, mk("a", "complete", "2026-01-01T00:00:00Z"));
    saveAnswer(d, mk("b", "complete", "2026-01-01T00:01:00Z"));
    saveAnswer(d, mk("c", "stopped", "2026-01-01T00:02:00Z"));
    setPinned(d, "b", true, new Date("2026-01-02T00:00:00Z"));
    setPinned(d, "a", true, new Date("2026-01-03T00:00:00Z"));
    expect(() => setPinned(d, "c", true)).toThrow(/complete answers/);
    expect(reportAnswers(d, p.id).map((a) => a.id)).toEqual(["b", "a"]);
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
});
