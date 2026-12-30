import { defineConfig } from "@playwright/test";

// These match apps/api/tests/e2e-backend.ts and stay clear of the dev servers.
const web = "http://localhost:3100";
const api = "http://127.0.0.1:4100";
const auth = "http://127.0.0.1:4101";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "*.e2e.ts",
  timeout: 180_000,
  expect: { timeout: 15_000 },
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: {
    baseURL: web,
    // For example "msedge" or "chrome", to use an installed browser.
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
    // Not the business timezone, so a mix-up between the two fails the test.
    timezoneId: "America/New_York",
    locale: "en-US",
    trace: "retain-on-failure",
  },
  webServer: [
    {
      command: "node --import tsx tests/e2e-backend.ts",
      cwd: "../api",
      url: `${api}/health`,
      timeout: 120_000,
      gracefulShutdown: { signal: "SIGTERM", timeout: 10_000 },
    },
    {
      command: "npm run build && npm run start -- --port 3100",
      url: web,
      timeout: 300_000,
      env: {
        NEXT_PUBLIC_API_URL: api,
        NEXT_PUBLIC_SUPABASE_URL: auth,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "browser-test",
      },
    },
  ],
});
