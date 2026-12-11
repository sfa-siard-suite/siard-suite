import { configDefaults, defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// dev: the backend runs via quarkusDev on localhost:8081, next to the local app's 8080 and 5173
// (remote web app design D9)
const backend = { target: "http://localhost:8081" };

export default defineConfig({
  plugins: [react()],
  server: {
    host: "localhost",
    port: 5174,
    strictPort: true,
    proxy: {
      "/api": backend,
      "/q": backend,
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    // e2e/ holds the Playwright smoke test, run by the e2eTest Gradle task
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
