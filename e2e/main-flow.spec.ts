import { expect, test, type Page } from "@playwright/test";

const LIBRARY = [
  "The central library opened until 9 pm on weekdays in 2025.",
  "Branch libraries kept their usual hours and closed at 6 pm.",
  "Evening visitors were mostly students, who said the evening hours were the only time they could study in a quiet place.",
  "Staff costs for the longer hours came to about 14 lakh rupees for the year.",
  "The city has not decided whether to keep the late opening in 2026.",
  "Weekend hours did not change during the trial.",
].join(" ");

async function openSample(page: Page) {
  await page.goto("/");
  await page.getByRole("link", { name: /Should Ravipur expand/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Should Ravipur expand/ })).toBeVisible();
}

test("ask, check a citation, build and download the report", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "What does each roof cost?" }).click();
  const answer = page.locator("article.answer").first();
  await expect(answer.getByText(/quotes were checked against the source text/)).toBeVisible();
  await expect(answer.getByText("Your sources may disagree")).toBeVisible();

  // A citation opens the source with the passage highlighted, and focus moves into the panel.
  await answer.locator("button.cite").first().click();
  const viewer = page.getByRole("region", { name: /^Source:/ });
  await expect(viewer.locator("mark")).toBeVisible();
  await expect(page.locator(".side h2")).toBeFocused();
  // Esc closes it and focus goes back to the citation.
  await page.keyboard.press("Escape");
  await expect(viewer).toHaveCount(0);
  await expect(answer.locator("button.cite").first()).toBeFocused();

  await answer.getByRole("button", { name: "Add to report" }).click();
  await expect(answer.getByRole("button", { name: "In report" })).toBeVisible();
  await page.locator(".topbar").getByRole("button", { name: /Report/ }).click();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download Markdown" }).click();
  const file = await download;
  const md = await (await file.createReadStream()).toArray();
  const text = Buffer.concat(md).toString("utf8");
  expect(text).toContain("## What does each roof cost?");
  expect(text).toMatch(/\[\^1\]: .+: "/);

  // It is all still there after a reload.
  await page.reload();
  await expect(page.getByRole("button", { name: "In report" })).toBeVisible();
});

test("Stop keeps the partial answer, marked as stopped, across a reload", async ({ page }) => {
  await openSample(page);
  await page.getByRole("textbox", { name: /Ask a question/ }).fill("How much did the pilot cool people's homes?");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: /Stop/ })).toBeVisible();
  await expect(page.locator("article.answer .finding").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Stopped before the end.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Ask again" })).toBeVisible();
  // The server saved it: it comes back after a reload, still stopped and not pinnable.
  await expect.poll(async () => {
    await page.reload();
    return page.getByText("Stopped before the end.").count();
  }).toBe(1);
  await expect(page.getByRole("button", { name: "Add to report" })).toHaveCount(0);
});

test("questions the sources don't cover say so", async ({ page }) => {
  await openSample(page);
  await page.getByRole("textbox", { name: /Ask a question/ }).fill("What is the capital of France?");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Not in your sources")).toBeVisible();
});

test("add a pasted source, then remove it", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "New project" }).click();
  await page.getByLabel("What are you researching?").fill("Library opening hours");
  await page.getByRole("button", { name: "Create project" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Library opening hours" })).toBeVisible();
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Title").fill("Branch survey");
  await page.getByRole("textbox", { name: /^Text/ }).fill(LIBRARY);
  await page.getByRole("button", { name: "Add source" }).click();
  await expect(page.getByRole("region", { name: "Source: Branch survey" })).toBeVisible();
  await page.getByRole("textbox", { name: /Ask a question/ }).fill("Who were the evening visitors?");
  await page.keyboard.press("Enter");
  await expect(page.locator("article.answer").getByText(/mostly students/)).toBeVisible();
  await page.getByRole("button", { name: "Remove Branch survey" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText(/Earlier answers keep their quotes/)).toBeVisible();
});

test("web import refuses a private address", async ({ page }) => {
  await openSample(page);
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByRole("tab", { name: "Web page" }).click();
  await page.getByLabel("Web address").fill("http://169.254.169.254/latest/meta-data");
  await page.getByRole("button", { name: "Import page" }).click();
  await expect(page.locator(".form-error")).toContainText("private network");
});
