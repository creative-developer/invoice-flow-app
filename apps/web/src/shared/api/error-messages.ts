import { SUPPORT_EMAIL } from "@shared/config/support"

import type { ErrorCode, ErrorResponse } from "./generated/model"
import { ApiError, NetworkError, isCanceled } from "./http-client"

export type ErrorMessages = Record<
  ErrorCode,
  string | ((body: ErrorResponse) => string)
>

const GENERAL_MESSAGE = "Something went wrong. Please try again later."

// Rounded up: 90 → "2 minutes", 3600 → "1 hour", 86400 → "24 hours"
export function formatWait(seconds: number) {
  const minutes = Math.max(1, Math.ceil(seconds / 60))
  const [value, unit] =
    minutes < 60 ? [minutes, "minute"] : [Math.ceil(minutes / 60), "hour"]
  return new Intl.NumberFormat("en", {
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(value)
}

// The type makes a new code fail the type check until it has a text
const messages: ErrorMessages = {
  disposable_email: `Please use a permanent email address. If this one is permanent, write to ${SUPPORT_EMAIL}.`,
  email_taken:
    "This email already has an account. Sign in or reset your password.",
  foreign_origin: GENERAL_MESSAGE,
  // The form puts a text under each field that the API names
  invalid_request: GENERAL_MESSAGE,
  link_expired: "This link has expired or has already been used.",
  link_for_another_account: "This link is for a different account",
  not_signed_in: "Your session has ended. Please sign in again.",
  password_too_common:
    "This password is too common. Choose a less predictable one.",
  password_too_long: "Use at most 128 characters.",
  password_too_short: "Use at least 8 characters.",
  too_many_attempts: ({ retry_after }) =>
    retry_after === null
      ? "Too many attempts. Please try again later."
      : `Too many attempts. Try again in ${formatWait(retry_after)}.`,
  wrong_current_password: "The current password is incorrect.",
  wrong_email_or_password: "Email or password is incorrect.",
}

// A feature can replace the general text for a code with its own.
// null: nothing to show, because the request was canceled
export function getErrorMessage(
  error: Error,
  ownMessages?: Partial<ErrorMessages>
): string | null {
  if (isCanceled(error)) return null
  if (error instanceof NetworkError) {
    return "Could not reach the server. Please try again."
  }
  if (!(error instanceof ApiError) || !error.body) return GENERAL_MESSAGE
  const { code } = error.body
  const message = ownMessages?.[code] ?? messages[code]
  return typeof message === "string" ? message : message(error.body)
}
