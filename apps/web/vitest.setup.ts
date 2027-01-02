import "@testing-library/jest-dom/vitest"
import { cleanup } from "@testing-library/react"
import { afterAll, afterEach, beforeAll } from "vitest"

import { server } from "@shared/api/test-server"

beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => {
  cleanup()
  server.resetHandlers()
})
afterAll(() => server.close())

// jsdom has no Web Locks. One queue is enough for one tab; the tabs themselves are
// tested in Playwright
let queue: Promise<unknown> = Promise.resolve()

Object.defineProperty(navigator, "locks", {
  value: {
    request: (_name: string, action: () => Promise<unknown>) => {
      const result = queue.then(action)
      queue = result.catch(() => undefined)
      return result
    },
  },
})
