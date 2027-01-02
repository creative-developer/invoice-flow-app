import { defineConfig, devices } from "@playwright/test"

import {
  API_PORT,
  API_URL,
  CLIENT_IP_HEADER,
  DATABASE,
  WEB_PORT,
  WEB_URL,
} from "./e2e/support/settings"

const isCI = Boolean(process.env.CI)

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: isCI,
  reporter: isCI ? [["github"], ["html", { open: "never" }]] : "list",
  use: { baseURL: WEB_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: devices["Desktop Chrome"] }],
  webServer: [
    {
      name: "API",
      command: "uv run python ../web/e2e/support/start_api.py",
      cwd: "../api",
      url: `${API_URL}/api/v1/utils/health-check/`,
      // Never a server that is already there: it may use another database
      reuseExistingServer: false,
      stdout: "pipe",
      env: {
        E2E_DATABASE: DATABASE,
        E2E_API_PORT: String(API_PORT),
        // start_api.py keeps the API from reading .env, so all it needs is here
        PROJECT_NAME: "Invoice App",
        FASTAPI_ENV: "development",
        FRONTEND_HOST: WEB_URL,
        CLIENT_IP_HEADER,
        // Only for this API
        SECRET_KEY: "browser-tests-only-not-a-secret-0123456789",
        // Mailpit: tests must not send real mail
        SMTP_HOST: "localhost",
        SMTP_PORT: "1025",
        SMTP_TLS: "false",
        SMTP_SSL: "false",
        EMAILS_FROM_EMAIL: "info@example.com",
      },
    },
    {
      name: "Web",
      // A build, because the address of the API is fixed in it
      command: `pnpm exec next build && pnpm exec next start --port ${WEB_PORT}`,
      url: `${WEB_URL}/sign-up`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: { NEXT_PUBLIC_API_URL: API_URL },
    },
  ],
})
