import { defineConfig, devices } from "@playwright/test";

// The smoke test starts the packaged backend itself (e2e/app.ts); run it through
// ./gradlew :siard-web:remote:e2eTest, which builds the backend and passes its location.
export default defineConfig({
  testDir: "e2e",
  workers: 1,
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    trace: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      // Playwright's own pinned Chromium build, installed by the playwrightInstall Gradle task
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
