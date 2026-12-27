import { inspect } from "node:util"

import { delay } from "msw"
import { describe, expect, test, vi } from "vitest"

import {
  changeName,
  changePassword,
  signIn,
  signOut,
  signUp,
} from "./generated/endpoints/auth/auth"
import { readCurrentPerson } from "./generated/endpoints/current-person/current-person"
import {
  InvalidResponseError,
  isCanceled,
  isNotSignedIn,
  NetworkError,
} from "./http-client"
import {
  apiUrl,
  http,
  HttpResponse,
  noContent,
  refuse,
  server,
} from "./test-server"

const anna = {
  id: "0b0e7a52-5f0c-4a3e-9d0e-3f1f6f1f2a11",
  name: "Anna",
  email: "anna@forma.example",
  email_confirmed: false,
  workspaces: [
    {
      id: "6f3c1f0e-0a5b-4b53-8b57-0d7a3f0f6c22",
      name: "Anna's workspace",
      role: "owner",
    },
  ],
}

test("gives the answer that follows the contract", async () => {
  server.use(http.get(apiUrl("/me"), () => HttpResponse.json(anna)))

  await expect(readCurrentPerson()).resolves.toEqual(anna)
})

test("refuses an answer outside the contract", async () => {
  server.use(
    http.get(apiUrl("/me"), () =>
      HttpResponse.json({ ...anna, email_confirmed: "no" })
    )
  )

  await expect(readCurrentPerson()).rejects.toBeInstanceOf(InvalidResponseError)
})

test("accepts a new field in an answer, but does not pass it on", async () => {
  server.use(
    http.get(apiUrl("/me"), () => HttpResponse.json({ ...anna, age: 30 }))
  )

  await expect(readCurrentPerson()).resolves.toEqual(anna)
})

test("turns a refusal into an error with its code", async () => {
  server.use(
    http.post(apiUrl("/auth/sign-up"), () => refuse(409, "email_taken"))
  )

  await expect(
    signUp({ name: "Anna", email: anna.email, password: "a long password" })
  ).rejects.toMatchObject({
    name: "ApiError",
    status: 409,
    body: { code: "email_taken" },
  })
})

test("does not trust a failure that is not in the API's shape", async () => {
  server.use(
    http.get(apiUrl("/me"), () =>
      HttpResponse.text("Bad gateway", { status: 502 })
    )
  )

  await expect(readCurrentPerson()).rejects.toMatchObject({
    name: "ApiError",
    status: 502,
    body: null,
  })
})

test("does not keep the password in the error", async () => {
  server.use(http.post(apiUrl("/auth/sign-in"), () => HttpResponse.error()))

  const error = await signIn({
    email: anna.email,
    password: "a long password",
  }).catch((error: unknown) => error)

  expect(error).toBeInstanceOf(NetworkError)
  expect(inspect(error, { depth: null })).not.toContain("a long password")
})

test("reports a canceled request as canceled", async () => {
  server.use(http.get(apiUrl("/me"), () => delay("infinite")))
  const controller = new AbortController()

  const request = readCurrentPerson({ signal: controller.signal })
  controller.abort()

  await expect(request).rejects.toSatisfy(isCanceled)
})

describe("renewing the session", () => {
  test("requests that fail together share one refresh, and each is repeated", async () => {
    let isRenewed = false
    let refreshes = 0
    let reads = 0
    server.use(
      http.get(apiUrl("/me"), () => {
        reads += 1
        return isRenewed
          ? HttpResponse.json(anna)
          : refuse(401, "not_signed_in")
      }),
      http.post(apiUrl("/auth/refresh"), async () => {
        refreshes += 1
        await delay(50)
        isRenewed = true
        return noContent()
      })
    )

    await expect(
      Promise.all([
        readCurrentPerson(),
        readCurrentPerson(),
        readCurrentPerson(),
      ])
    ).resolves.toEqual([anna, anna, anna])
    expect(refreshes).toBe(1)
    expect(reads).toBe(6)
  })

  test("repeats an action with what it was sent with", async () => {
    let isRenewed = false
    const bodies: unknown[] = []
    server.use(
      http.post(apiUrl("/auth/change-name"), async ({ request }) => {
        bodies.push(await request.json())
        return isRenewed ? noContent() : refuse(401, "not_signed_in")
      }),
      http.post(apiUrl("/auth/refresh"), () => {
        isRenewed = true
        return noContent()
      })
    )

    await changeName({ name: "Anna Maria" })

    expect(bodies).toEqual([{ name: "Anna Maria" }, { name: "Anna Maria" }])
  })

  test("does not loop when the repeated request is refused too", async () => {
    let refreshes = 0
    let reads = 0
    server.use(
      http.get(apiUrl("/me"), () => {
        reads += 1
        return refuse(401, "not_signed_in")
      }),
      http.post(apiUrl("/auth/refresh"), () => {
        refreshes += 1
        return noContent()
      })
    )

    await expect(readCurrentPerson()).rejects.toSatisfy(isNotSignedIn)
    expect(refreshes).toBe(1)
    expect(reads).toBe(2)
  })

  test("does not loop when the refresh itself is refused", async () => {
    let refreshes = 0
    let reads = 0
    server.use(
      http.get(apiUrl("/me"), () => {
        reads += 1
        return refuse(401, "not_signed_in")
      }),
      http.post(apiUrl("/auth/refresh"), () => {
        refreshes += 1
        return refuse(401, "not_signed_in")
      })
    )

    await expect(readCurrentPerson()).rejects.toSatisfy(isNotSignedIn)
    expect(refreshes).toBe(1)
    expect(reads).toBe(1)
  })

  test("an unreachable server during the refresh does not look like a sign-out", async () => {
    server.use(
      http.get(apiUrl("/me"), () => refuse(401, "not_signed_in")),
      http.post(apiUrl("/auth/refresh"), () => HttpResponse.error())
    )

    await expect(readCurrentPerson()).rejects.toBeInstanceOf(NetworkError)
  })

  test.each([
    {
      where: "at sign-in",
      path: "/auth/sign-in",
      status: 401,
      code: "wrong_email_or_password" as const,
      act: () => signIn({ email: anna.email, password: "wrong" }),
    },
    {
      where: "when changing the password",
      path: "/auth/change-password",
      status: 400,
      code: "wrong_current_password" as const,
      act: () =>
        changePassword({ current_password: "wrong", new_password: "new one" }),
    },
  ])("does not refresh after a wrong password $where", async (attempt) => {
    let attempts = 0
    let refreshes = 0
    server.use(
      http.post(apiUrl(attempt.path), () => {
        attempts += 1
        return refuse(attempt.status, attempt.code)
      }),
      http.post(apiUrl("/auth/refresh"), () => {
        refreshes += 1
        return noContent()
      })
    )

    await expect(attempt.act()).rejects.toMatchObject({
      body: { code: attempt.code },
    })
    expect(attempts).toBe(1)
    expect(refreshes).toBe(0)
  })

  test("a sign-out waits for a refresh that is under way", async () => {
    const finished: string[] = []
    server.use(
      http.get(apiUrl("/me"), () => refuse(401, "not_signed_in")),
      http.post(apiUrl("/auth/refresh"), async () => {
        finished.push("refresh started")
        await delay(50)
        finished.push("refresh")
        return noContent()
      }),
      http.post(apiUrl("/auth/sign-out"), () => {
        finished.push("sign-out")
        return noContent()
      })
    )

    const read = readCurrentPerson().catch(() => undefined)
    await vi.waitFor(() => expect(finished).toEqual(["refresh started"]))
    await signOut()
    await read

    expect(finished).toEqual(["refresh started", "refresh", "sign-out"])
  })

  test("tells the other tabs about a sign-out, but not about a failed one", async () => {
    const otherTab = new BroadcastChannel("session")
    const told = vi.fn()
    otherTab.addEventListener("message", told)
    server.use(
      http.post(apiUrl("/auth/sign-out"), () => HttpResponse.error(), {
        once: true,
      }),
      http.post(apiUrl("/auth/sign-out"), () => noContent())
    )

    await expect(signOut()).rejects.toBeInstanceOf(NetworkError)
    await delay(50)
    expect(told).not.toHaveBeenCalled()

    await signOut()
    await vi.waitFor(() => expect(told).toHaveBeenCalledOnce())
    otherTab.close()
  })
})
