import { onlineManager, QueryClientProvider } from "@tanstack/react-query"
import { cleanup, renderHook } from "@testing-library/react"
import { delay } from "msw"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { useSignIn, useSignOut } from "./generated/endpoints/auth/auth"
import { useReadCurrentPerson } from "./generated/endpoints/current-person/current-person"
import { createQueryClient } from "./query-client"
import { onSessionExpired } from "./session"
import { apiUrl, http, HttpResponse, refuse, server } from "./test-server"

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
})
afterEach(() => {
  cleanup()
  onlineManager.setOnline(true)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function render<Result>(hook: () => Result) {
  const client = createQueryClient()
  return renderHook(hook, {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    ),
  }).result
}

// Lets answers already on their way arrive, without moving the faked timers
const settle = async () => {
  for (let turn = 0; turn < 20; turn += 1) {
    await new Promise((resolve) => setImmediate(resolve))
  }
}

// Lets half a minute pass, far more than the pauses and the timeout take. In small
// steps, so that an answer comes before the clock reaches its timeout
async function waitLong() {
  for (let second = 0; second < 30; second += 1) {
    await settle()
    await vi.advanceTimersByTimeAsync(1000)
  }
  await settle()
}

const failures = {
  "the API failed": () => HttpResponse.json(null, { status: 500 }),
  "there was no connection": () => HttpResponse.error(),
  "the API refused": () => refuse(403, "foreign_origin"),
  "the answer is outside the contract": () => HttpResponse.json({ id: 1 }),
  "no answer came in time": async () => {
    await delay("infinite")
    return undefined
  },
}

test.each([
  { reason: "the API failed", attempts: 3 },
  { reason: "there was no connection", attempts: 3 },
  { reason: "the API refused", attempts: 1 },
  { reason: "the answer is outside the contract", attempts: 1 },
  { reason: "no answer came in time", attempts: 1 },
] as const)("sends a read $attempts time(s) when $reason", async (row) => {
  vi.spyOn(console, "error").mockImplementation(() => {})
  let attempts = 0
  server.use(
    http.get(apiUrl("/me"), () => {
      attempts += 1
      return failures[row.reason]()
    })
  )

  const read = render(() => useReadCurrentPerson())
  await waitLong()

  expect(read.current.isError).toBe(true)
  expect(attempts).toBe(row.attempts)
})

test("gives up on an answer after 10 seconds", async () => {
  server.use(http.get(apiUrl("/me"), failures["no answer came in time"]))

  const read = render(() => useReadCurrentPerson())
  await settle()
  await vi.advanceTimersByTimeAsync(9990)
  await settle()
  expect(read.current.isPending).toBe(true)
  await vi.advanceTimersByTimeAsync(10)
  await settle()
  // React hears of it a moment later
  await vi.advanceTimersByTimeAsync(10)
  await settle()

  expect(read.current.error).toMatchObject({
    name: "NetworkError",
    isTimeout: true,
  })
})

test("waits 1 second, then 2, between the attempts of a read", async () => {
  let attempts = 0
  server.use(
    http.get(apiUrl("/me"), () => {
      attempts += 1
      return HttpResponse.json(null, { status: 503 })
    })
  )

  render(() => useReadCurrentPerson())
  await settle()
  await vi.advanceTimersByTimeAsync(990)
  await settle()
  expect(attempts).toBe(1)
  await vi.advanceTimersByTimeAsync(10)
  await settle()
  expect(attempts).toBe(2)
  await vi.advanceTimersByTimeAsync(1990)
  await settle()
  expect(attempts).toBe(2)
  await vi.advanceTimersByTimeAsync(10)
  await settle()
  expect(attempts).toBe(3)
})

test.each([
  "the API failed",
  "there was no connection",
  "the API refused",
  "no answer came in time",
] as const)("never repeats an action when %s", async (reason) => {
  let attempts = 0
  server.use(
    http.post(apiUrl("/auth/sign-in"), () => {
      attempts += 1
      return failures[reason]()
    })
  )

  const signIn = render(() => useSignIn())
  signIn.current.mutate({
    data: { email: "anna@forma.example", password: "a long password" },
  })
  await waitLong()

  expect(signIn.current.isError).toBe(true)
  expect(attempts).toBe(1)
})

test("an action started offline fails at once and is not sent later", async () => {
  onlineManager.setOnline(false)
  let attempts = 0
  server.use(
    http.post(apiUrl("/auth/sign-out"), () => {
      attempts += 1
      return HttpResponse.error()
    })
  )

  const signOut = render(() => useSignOut())
  signOut.current.mutate()
  await vi.waitFor(() => expect(signOut.current.isError).toBe(true))

  onlineManager.setOnline(true)
  await waitLong()
  expect(attempts).toBe(1)
})

test("reports the end of the session", async () => {
  const onExpired = vi.fn()
  const stop = onSessionExpired(onExpired)
  server.use(
    http.get(apiUrl("/me"), () => refuse(401, "not_signed_in")),
    http.post(apiUrl("/auth/refresh"), () => refuse(401, "not_signed_in"))
  )

  const read = render(() => useReadCurrentPerson())
  await vi.waitFor(() => expect(read.current.isError).toBe(true))

  expect(onExpired).toHaveBeenCalledOnce()
  stop()
})

test("logs an answer outside the contract without its values", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {})
  server.use(
    http.get(apiUrl("/me"), () =>
      HttpResponse.json({ id: "anna@forma.example" })
    )
  )

  const read = render(() => useReadCurrentPerson())
  await vi.waitFor(() => expect(read.current.isError).toBe(true))

  expect(log).toHaveBeenCalledOnce()
  expect(JSON.stringify(log.mock.calls)).toContain("/api/v1/me")
  expect(JSON.stringify(log.mock.calls)).not.toContain("anna@forma.example")
})
