import { existsSync } from "node:fs";
import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests run against the development servers (`npm run dev`):
 * the bundled mocks refuse to start with NODE_ENV=production by design.
 * If Playwright's own Chromium is not installed, a locally installed Chrome or Edge is used.
 */
const bundled = (() => {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return existsSync(require("playwright-core").chromium.executablePath());
  } catch {
    return false;
  }
})();
const channel = bundled ? undefined : existsSync("C:/Program Files/Google/Chrome/Application/chrome.exe") || existsSync("/usr/bin/google-chrome") ? "chrome" : "msedge";

export default defineConfig({
  testDir: "e2e",
  globalSetup: "./e2e/global-setup.ts",
  timeout: 180_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3100", channel, trace: "retain-on-failure", locale: "de-DE", timezoneId: "Europe/Berlin", navigationTimeout: 120_000, actionTimeout: 30_000 },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], channel }, testIgnore: /mobile\.spec/ },
    { name: "mobile", use: { ...devices["Pixel 7"], channel }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3100/robots.txt",
    reuseExistingServer: true,
    timeout: 300_000,
  },
});
