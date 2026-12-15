import { defineConfig } from "vitest/config"

// Opt-in smoke tests against a real service: `npx vitest run -c scripts/vitest.live.config.ts`.
export default defineConfig({
  test: { environment: "node", include: ["scripts/**/*.live.test.ts"], testTimeout: 60_000 },
})
