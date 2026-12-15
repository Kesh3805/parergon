import { defineConfig, devices } from "@playwright/test";

/**
 * PRD §14 measurements against a production build. One worker, so timings are not skewed by other
 * tests, and no trace, whose DOM snapshots would be timed along with the page. PW_CHANNEL runs an installed browser; METRICS_BROWSERS=all adds Firefox and WebKit.
 */
const PORT = 4180;
const channel = process.env.PW_CHANNEL;

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/manifest.ts",
  workers: 1,
  forbidOnly: !!process.env.CI,
  timeout: 120_000,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", viewport: { width: 1200, height: 900 } },
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1200, height: 900 }, ...(channel ? { channel } : {}) } },
    ...(process.env.METRICS_BROWSERS === "all"
      ? [
          { name: "firefox", use: { ...devices["Desktop Firefox"], viewport: { width: 1200, height: 900 } } },
          { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1200, height: 900 } } },
        ]
      : []),
  ],
  webServer: {
    // Measures what is in the working tree: packages are built first and no running server is reused.
    command: `pnpm --filter @parergon/core --filter @parergon/react run build && pnpm exec vite build && pnpm exec vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
