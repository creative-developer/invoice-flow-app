// What a run of the browser tests takes for itself. Two runs at once, such as in two
// worktrees, need different values
export const API_PORT = Number(process.env.E2E_API_PORT ?? 8100)
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3100)
// Dropped and created again by every run. The name must end in "_e2e"
export const DATABASE = process.env.E2E_DATABASE ?? "app_e2e"

// Shared by all runs: a test looks for messages to its own address
export const MAILPIT_URL =
  process.env.E2E_MAILPIT_URL ?? "http://localhost:8025"

export const API_URL = `http://localhost:${API_PORT}`
export const WEB_URL = `http://localhost:${WEB_PORT}`

// The API counts sign-ups by the address in this header, so that each test can
// have an address of its own
export const CLIENT_IP_HEADER = "X-E2E-Client-IP"
