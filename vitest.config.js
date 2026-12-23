import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    env: { DEAFTLY_RELEASES_FIXTURE: "test/fixtures/releases.json", DEAFTLY_HELP_FIXTURE: "test/fixtures/help" },
    include: ["test/**/*.test.js"],
    passWithNoTests: true,
    coverage: {
      provider: "v8",
      include: ["**/*.{js,mjs}"],
      exclude: [".*/**", "dist/**", "test/**", "e2e/**", "*.config.js", "*.conf.js"],
      reporter: ["text", "lcov"],
    },
  },
});
