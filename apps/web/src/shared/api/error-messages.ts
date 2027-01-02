import { SUPPORT_EMAIL } from "@shared/config/support"

import type { ErrorCode, ErrorResponse } from "./generated/model"
import { ApiError, NetworkError, isCanceled } from "./http-client"

// In two parts where a toast shows them on two lines: what happened, and what to do
type Message = string | readonly [title: string, text: string]

export type ErrorMessages = Record<
  ErrorCode,
  Message | ((body: ErrorResponse) => Message)
>

const GENERAL_MESSAGE = [
  "Something went wrong.",
  "Please try again later.",
] as const
const NO_ANSWER = ["Could not reach the server.", "Please try again."] as const

// Also shown without an error: when an address has no token, or on the sign-in page
export const LINK_EXPIRED = "This link has expired or has already been used."
export const LINK_FOR_ANOTHER_ACCOUNT = "This link is for a different account"
export const SESSION_ENDED = "Your session has ended. Please sign in again."

// Words that a form turns into links. Build a message from them, so that a new wording
// does not lose the link
export const linkWords = {
  signIn: "Sign in",
  resetPassword: "reset your password",
  support: SUPPORT_EMAIL,
}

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
  disposable_email: `Please use a permanent email address. If this one is permanent, write to ${linkWords.support}.`,
  email_taken: `This email already has an account. ${linkWords.signIn} or ${linkWords.resetPassword}.`,
  foreign_origin: GENERAL_MESSAGE,
  // The form puts a text under each field that the API names
  invalid_request: GENERAL_MESSAGE,
  link_expired: LINK_EXPIRED,
  link_for_another_account: LINK_FOR_ANOTHER_ACCOUNT,
  not_signed_in: SESSION_ENDED,
  password_too_common:
    "This password is too common. Choose a less predictable one.",
  password_too_long: "Use at most 128 characters.",
  password_too_short: "Use at least 8 characters.",
  too_many_attempts: ({ retry_after }) => [
    "Too many attempts.",
    retry_after === null
      ? "Please try again later."
      : `Try again in ${formatWait(retry_after)}.`,
  ],
  wrong_current_password: "The current password is incorrect.",
  wrong_email_or_password: "Email or password is incorrect.",
}

function findMessage(
  error: Error,
  ownMessages?: Partial<ErrorMessages>
): Message | null {
  if (isCanceled(error)) return null
  if (error instanceof NetworkError) return NO_ANSWER
  if (!(error instanceof ApiError) || !error.body) return GENERAL_MESSAGE
  const { code } = error.body
  const message = ownMessages?.[code] ?? messages[code]
  return typeof message === "function" ? message(error.body) : message
}

// A feature can replace the general text for a code with its own.
// null: nothing to show, because the request was canceled
export function getErrorMessage(
  error: Error,
  ownMessages?: Partial<ErrorMessages>
): string | null {
  const message = findMessage(error, ownMessages)
  return message && [message].flat().join(" ")
}

// The same text for a toast, which shows it on two lines
export function getErrorLines(error: Error) {
  const message = findMessage(error)
  if (!message) return null
  const [title, text = ""] = [message].flat()
  return { title, text }
}
