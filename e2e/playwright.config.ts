import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests drive two emulated phones against a running copy of the game.
 *
 * - In CI they run against the pull request's preview deployment: set E2E_BASE_URL.
 * - Locally, with no E2E_BASE_URL, Playwright starts `vite dev` (Worker + Durable
 *   Objects in workerd) and tests against that.
 */
const baseUrlUnderTest = process.env.E2E_BASE_URL ?? "http://localhost:5173";
const shouldStartLocalDevServer = !process.env.E2E_BASE_URL;
// Lets the tests reuse a Chrome that's already installed (e.g. in sandboxes without internet).
const customChromiumExecutablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;

export default defineConfig({
  testDir: ".",
  timeout: 60_000,
  // One test at a time: each test drives two phones, each drawing a 3D scene with the
  // software renderer (no GPU on test machines). Two tests at once means four scenes
  // fighting for the CPU, which slows walking to a crawl and makes timings flaky.
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: baseUrlUnderTest,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(customChromiumExecutablePath ? { launchOptions: { executablePath: customChromiumExecutablePath } } : {}),
  },
  projects: [{ name: "two-phones", use: { ...devices["Pixel 7"], browserName: "chromium" } }],
  ...(shouldStartLocalDevServer
    ? {
        webServer: {
          command: "pnpm --filter @cyrus/game dev --port 5173 --strictPort",
          url: "http://localhost:5173",
          reuseExistingServer: true,
          timeout: 120_000,
        },
      }
    : {}),
});
