import { describe, expect, test } from "vitest"

import { formatWait, getErrorMessage } from "./error-messages"
import { readCurrentPerson } from "./generated/endpoints/current-person/current-person"
import type { ErrorCode } from "./generated/model"
import { ApiError, InvalidResponseError, NetworkError } from "./http-client"

const GENERAL = "Something went wrong. Please try again later."

const refusal = (code: ErrorCode, retry_after: number | null = null) =>
  new ApiError(400, {
    code,
    message: "For developers only",
    fields: [],
    retry_after,
  })

// The texts are decided in #58 and #26
test.each<[ErrorCode, string]>([
  ["wrong_email_or_password", "Email or password is incorrect."],
  [
    "email_taken",
    "This email already has an account. Sign in or reset your password.",
  ],
  [
    "disposable_email",
    "Please use a permanent email address. If this one is permanent, write to support@invoiceflow.example.",
  ],
  ["password_too_short", "Use at least 8 characters."],
  ["password_too_long", "Use at most 128 characters."],
  [
    "password_too_common",
    "This password is too common. Choose a less predictable one.",
  ],
  ["wrong_current_password", "The current password is incorrect."],
  ["link_expired", "This link has expired or has already been used."],
  ["link_for_another_account", "This link is for a different account"],
  ["not_signed_in", "Your session has ended. Please sign in again."],
  ["foreign_origin", GENERAL],
  ["invalid_request", GENERAL],
])("%s has its text", (code, text) => {
  expect(getErrorMessage(refusal(code))).toBe(text)
})

test.each([
  [1, "1 minute"],
  [60, "1 minute"],
  [61, "2 minutes"],
  [2550, "43 minutes"],
  [3540, "59 minutes"],
  [3541, "1 hour"],
  [3600, "1 hour"],
  [3601, "2 hours"],
  [86400, "24 hours"],
])("a wait of %i seconds is shown as %s", (seconds, wait) => {
  expect(getErrorMessage(refusal("too_many_attempts", seconds))).toBe(
    `Too many attempts. Try again in ${wait}.`
  )
})

test("too many attempts without a known wait", () => {
  expect(getErrorMessage(refusal("too_many_attempts"))).toBe(
    "Too many attempts. Please try again later."
  )
})

describe("a failure without a code", () => {
  test.each([
    [
      "no answer",
      new NetworkError(false),
      "Could not reach the server. Please try again.",
    ],
    [
      "a timeout",
      new NetworkError(true),
      "Could not reach the server. Please try again.",
    ],
    ["a failed API", new ApiError(500, null), GENERAL],
    [
      "an answer outside the contract",
      new InvalidResponseError("/api/v1/me", []),
      GENERAL,
    ],
    ["a mistake in our code", new TypeError("x is not a function"), GENERAL],
  ])("%s", (_name, error, text) => {
    expect(getErrorMessage(error)).toBe(text)
  })

  test("a canceled request has no text", async () => {
    const signal = AbortSignal.abort()
    const error = await readCurrentPerson({ signal }).catch(
      (error: Error) => error
    )

    expect(getErrorMessage(error as Error)).toBeNull()
  })
})

test("a feature can replace a text with its own", () => {
  const ownMessages = {
    too_many_attempts: ({ retry_after }: { retry_after: number | null }) =>
      `Wait ${formatWait(retry_after ?? 0)}, or reset your password.`,
  }

  expect(getErrorMessage(refusal("too_many_attempts", 2550), ownMessages)).toBe(
    "Wait 43 minutes, or reset your password."
  )
  expect(getErrorMessage(refusal("link_expired"), ownMessages)).toBe(
    "This link has expired or has already been used."
  )
})
