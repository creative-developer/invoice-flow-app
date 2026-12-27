import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    // The address of the jsdom page itself, so that CORS does not get in the way
    env: { NEXT_PUBLIC_API_URL: "http://localhost:3000" },
    include: ["src/**/*.test.{ts,tsx}", "eslint/**/*.test.mjs"],
    setupFiles: ["./vitest.setup.ts"],
  },
})
