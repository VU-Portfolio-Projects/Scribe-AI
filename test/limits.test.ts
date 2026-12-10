import { describe, expect, it } from "vitest";
import { clientKey, hit, hitAll, LimitError, type Limit } from "../src/lib/limits";
import { cleanup } from "../src/lib/store";
import { testDb } from "./helpers/db";

const three: Limit = { what: "questions", max: 3, windowSec: 3600 };

describe("abuse limits", () => {
  it("allows up to the limit in a window, then refuses with a wait time", async () => {
    const d = await testDb();
    const t = new Date("2026-01-01T10:10:00Z");
    for (let i = 0; i < 3; i++) await hit(d, "k", three, t);
    const e = await hit(d, "k", three, t).catch((x: unknown) => x);
    expect(e).toBeInstanceOf(LimitError);
    expect((e as LimitError).status).toBe(429);
    expect((e as LimitError).retryAfterSec).toBe(50 * 60);
    expect((e as LimitError).message).toMatch(/3 an hour.*50 minutes/);
  });

  it("starts counting again in the next window", async () => {
    const d = await testDb();
    for (let i = 0; i < 3; i++) await hit(d, "k", three, new Date("2026-01-01T10:59:00Z"));
    await expect(hit(d, "k", three, new Date("2026-01-01T11:00:01Z"))).resolves.toMatchObject({ count: 1, remaining: 2 });
  });

  it("counts concurrent requests exactly", async () => {
    const d = await testDb();
    const t = new Date("2026-01-01T10:00:00Z");
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => hit(d, "k", three, t)));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
  });

  it("keeps keys apart and reports the first limit that is over", async () => {
    const d = await testDb();
    const t = new Date("2026-01-01T10:00:00Z");
    const one: Limit = { what: "imports", max: 1, windowSec: 3600 };
    await hitAll(d, [["a", one], ["b", three]], t);
    await expect(hitAll(d, [["a", one], ["b", three]], t)).rejects.toThrow(/imports/);
    await expect(hit(d, "c", one, t)).resolves.toMatchObject({ count: 1 });
  });

  it("cleanup drops expired counters", async () => {
    const d = await testDb();
    await hit(d, "k", three, new Date("2026-01-01T10:00:00Z"));
    await cleanup(d, new Date("2026-01-02T00:00:00Z"));
    await expect(hit(d, "k", three, new Date("2026-01-01T10:00:00Z"))).resolves.toMatchObject({ count: 1 });
  });

  it("hashes the client address instead of storing it", () => {
    const k = clientKey(new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" }));
    expect(k).not.toContain("203");
    expect(k).toBe(clientKey(new Headers({ "x-real-ip": "203.0.113.9" })));
    expect(k).not.toBe(clientKey(new Headers({ "x-real-ip": "203.0.113.10" })));
  });
});
