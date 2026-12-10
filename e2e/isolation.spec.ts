import { expect, test } from "@playwright/test";

test("each browser gets its own private workspace", async ({ browser }) => {
  const a = await browser.newContext();
  const b = await browser.newContext();
  const pa = await a.newPage();
  const pb = await b.newPage();

  await pa.goto("/");
  await pa.getByRole("button", { name: "New project" }).click();
  await pa.getByLabel("What are you researching?").fill("Only for browser A");
  await pa.getByRole("button", { name: "Create project" }).click();
  await expect(pa.getByRole("heading", { level: 1, name: "Only for browser A" })).toBeVisible();
  const url = pa.url();

  // Browser B has its own sample and can't see or open A's project.
  await pb.goto("/");
  await expect(pb.getByRole("link", { name: /Should Ravipur expand/ })).toBeVisible();
  await expect(pb.getByText("Only for browser A")).toHaveCount(0);
  const res = await pb.goto(url);
  expect(res?.status()).toBe(404);
  await expect(pb.getByRole("heading", { name: /isn.t here/ })).toBeVisible();
  const api = await pb.request.get(url.replace("/p/", "/api/projects/"));
  expect(api.status()).toBe(404);

  // Browser A can delete it and start over.
  await pa.goto("/");
  await pa.getByRole("button", { name: "Delete “Only for browser A”" }).click();
  await pa.getByRole("button", { name: "Delete", exact: true }).click();
  await expect(pa.getByText("Only for browser A")).toHaveCount(0);

  await a.close();
  await b.close();
});

test("the API refuses oversized and malformed input", async ({ request }) => {
  const list = await request.get("/api/projects");
  const [sample] = (await list.json()) as Array<{ id: string }>;
  const long = await request.post("/api/ask", { data: { projectId: sample!.id, question: "x".repeat(501) } });
  expect(long.status()).toBe(400);
  const big = await request.post(`/api/projects/${sample!.id}/sources`, { data: { title: "Big", text: "a ".repeat(40_000) } });
  expect(big.status()).toBe(400);
  expect((await big.json()).error.message).toMatch(/up to 60,000/);
});
