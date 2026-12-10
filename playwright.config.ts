import { defineConfig, devices } from "@playwright/test";

// By default the tests run against a local production build (`npm run build` first;
// `next start` reads DATABASE_URL from .env.production.local, the local Docker Postgres).
// Set E2E_BASE_URL to test a deployed site instead.
const PORT = 3407;
const baseURL = process.env.E2E_BASE_URL ?? `http://localhost:${PORT}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: `npx next start -p ${PORT}`,
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
        // Every test opens a fresh browser, and so a fresh workspace, from one address.
        env: { SCRIBE_LIMIT_NEW_WORKSPACES_PER_HOUR: "1000" },
      },
});
