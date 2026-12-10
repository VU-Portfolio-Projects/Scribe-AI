import { expect, test } from "@playwright/test";

// Screenshots of the key screens at phone and desktop widths, light and dark,
// for review and for the README. Written to screens/ (git-ignored).
for (const scheme of ["light", "dark"] as const) {
  for (const width of [360, 1440]) {
    test(`screens ${scheme} ${width}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: scheme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width < 500 ? 780 : 900 });
      const dir = `screens/${scheme}-${width}`;
      await page.goto("/");
      await page.screenshot({ path: `${dir}-home.png`, fullPage: true });
      await page.getByRole("link", { name: /Should Ravipur expand/ }).click();
      await page.getByRole("button", { name: "What does each roof cost?" }).click();
      const answer = page.locator("article.answer").first();
      await expect(answer.getByText(/checked against the source text/)).toBeVisible();
      await page.screenshot({ path: `${dir}-answer.png` });
      await answer.locator("button.cite").first().click();
      await expect(page.locator(".viewer mark")).toBeVisible();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${dir}-source.png` });
      await page.keyboard.press("Escape");
      if (width < 500) {
        await page.getByRole("button", { name: /Sources/ }).click();
        await page.waitForTimeout(300);
        await page.screenshot({ path: `${dir}-sources.png` });
      }
    });
  }
}

// The README and case study images. Run with DOCS_SHOTS=1 to rewrite docs/images/.
test("docs images", async ({ page }) => {
  test.skip(!process.env.DOCS_SHOTS, "set DOCS_SHOTS=1 to refresh docs/images");
  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/");
  await page.screenshot({ path: "docs/images/home.png" });
  await page.getByRole("link", { name: /Should Ravipur expand/ }).click();
  await page.screenshot({ path: "docs/images/workspace.png" });
  await page.getByRole("button", { name: "What does each roof cost?" }).click();
  const cost = page.locator("article.answer").first();
  await expect(cost.getByText(/checked against the source text/)).toBeVisible();
  await cost.locator(".callout.disagree").screenshot({ path: "docs/images/disagreement.png" });
  await cost.locator("button.cite").first().click();
  await expect(page.locator(".viewer mark")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "docs/images/answer-and-source.png" });
  await page.keyboard.press("Escape");
  await cost.getByRole("button", { name: "Add to report" }).click();
  for (const q of ["Did coated homes save on electricity bills?", "What is the capital of France?"]) {
    await page.getByRole("textbox", { name: /Ask a question/ }).fill(q);
    await page.keyboard.press("Enter");
    await expect(page.locator("article.answer").last().locator(".answer-foot")).toBeVisible();
  }
  const answers = page.locator("article.answer");
  await answers.nth(1).scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/images/honest-gaps.png" });
  await page.locator(".topbar").getByRole("button", { name: /Report/ }).click();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "docs/images/report.png" });

  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await page.locator(".topbar").getByRole("button", { name: /Report/ }).click();
  await page.locator("article.answer").first().locator("button.cite").nth(1).click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "docs/images/dark.png" });

  await page.emulateMedia({ colorScheme: "light", reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.keyboard.press("Escape");
  await page.locator("article.answer").first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: "docs/images/mobile.png" });
  await page.locator("article.answer").first().locator("button.cite").first().click();
  await page.waitForTimeout(400);
  await page.screenshot({ path: "docs/images/mobile-source.png" });
});
