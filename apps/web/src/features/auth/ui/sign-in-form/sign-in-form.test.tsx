import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, test } from "vitest"

import { renderWithApi } from "@shared/api/test-render"
import {
  apiUrl,
  http,
  HttpResponse,
  refuse,
  server,
} from "@shared/api/test-server"

import {
  saveSignInRecord,
  type SignInRecord,
} from "../../model/helpers/sign-in-record"
import { SignInForm } from "./sign-in-form"

const anna = { email: "anna@example.com", password: "quiet-river-41" }

let sent: unknown[] = []
beforeEach(() => {
  sent = []
  sessionStorage.clear()
})

function answerSignIn(answer: () => Response | Promise<Response>) {
  server.use(
    http.post(apiUrl("/auth/sign-in"), async ({ request }) => {
      sent.push(await request.json())
      return answer()
    })
  )
}

const field = (label: string) => screen.getByLabelText(label)
const submitButton = () => screen.getByRole("button", { name: "Sign in" })
const rememberMe = () =>
  screen.getByRole("checkbox", { name: "Remember me for 30 days" })

async function fillIn(values: Partial<typeof anna>) {
  const user = userEvent.setup()
  renderWithApi(<SignInForm />)
  if (values.email) await user.type(field("Email address"), values.email)
  if (values.password) await user.type(field("Password"), values.password)
  return user
}

async function signIn(values: Partial<typeof anna>) {
  const user = await fillIn(values)
  await user.click(submitButton())
  return user
}

function expectKept(values: typeof anna) {
  expect(field("Email address")).toHaveValue(values.email)
  expect(field("Password")).toHaveValue(values.password)
}

test("a password manager recognises the fields", async () => {
  await fillIn({})

  expect(field("Email address")).toHaveAttribute("autocomplete", "email")
  expect(field("Email address")).toHaveAttribute("type", "email")
  expect(field("Password")).toHaveAttribute("autocomplete", "current-password")
  expect(field("Password")).toHaveAttribute("type", "password")
})

test("the person is remembered only if they ask for it", async () => {
  answerSignIn(() => refuse(401, "wrong_email_or_password"))
  const user = await fillIn(anna)
  expect(rememberMe()).not.toBeChecked()

  await user.click(submitButton())
  await waitFor(() => expect(sent).toEqual([{ ...anna, remember_me: false }]))
  await screen.findByRole("alert")

  await user.click(rememberMe())
  await user.click(submitButton())
  await waitFor(() => expect(sent[1]).toEqual({ ...anna, remember_me: true }))
})

describe("an invalid form sends nothing", () => {
  test.each([
    ["no password", { password: "" }, "Password", "Enter your password."],
    [
      "a malformed email",
      { email: "anna@" },
      "Email address",
      "Enter a valid email address.",
    ],
    [
      "an email without a full domain",
      { email: "anna@example" },
      "Email address",
      "Enter a valid email address.",
    ],
  ])("%s", async (_case, wrong, label, text) => {
    answerSignIn(() => HttpResponse.error())
    await signIn({ ...anna, ...wrong })

    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    expect(field(label)).toBeInvalid()
    expect(field(label)).toHaveAccessibleDescription(text)
    expect(field(label)).toHaveFocus()
    expectKept({ ...anna, ...wrong })
    expect(sent).toEqual([])
  })
})

test("an address with rare characters is not malformed", async () => {
  answerSignIn(() => refuse(401, "wrong_email_or_password"))
  await signIn({ ...anna, email: "o&m/a@example.com" })

  await waitFor(() => expect(sent).toHaveLength(1))
  expect(sent[0]).toMatchObject({ email: "o&m/a@example.com" })
})

test("a wrong email or password is told under the password", async () => {
  answerSignIn(() => refuse(401, "wrong_email_or_password"))
  await signIn(anna)

  const text = "Email or password is incorrect."
  expect(await screen.findByRole("alert")).toHaveTextContent(text)
  expect(field("Password")).toBeInvalid()
  expect(field("Password")).toHaveAccessibleDescription(text)
  expect(field("Password")).toHaveFocus()
  expect(field("Email address")).toBeValid()
  expectKept(anna)
  expect(sent).toHaveLength(1)
})

test("invalid_request, under each field it names", async () => {
  answerSignIn(() =>
    refuse(422, "invalid_request", { fields: ["email", "password"] })
  )
  await signIn(anna)

  await waitFor(() =>
    expect(field("Email address")).toHaveAccessibleDescription(
      "Enter a valid email address."
    )
  )
  expect(field("Password")).toHaveAccessibleDescription("Enter your password.")
  expect(field("Email address")).toHaveFocus()
  expectKept(anna)
})

describe("any other failure appears above the form", () => {
  test.each([
    [
      "too many attempts",
      () => refuse(429, "too_many_attempts", { retry_after: 2550 }),
      "Too many attempts. Try again in 43 minutes, or reset your password.",
    ],
    [
      "no answer",
      () => HttpResponse.error(),
      "Could not reach the server. Please try again.",
    ],
    [
      "a failure of the API",
      () => HttpResponse.json(null, { status: 500 }),
      "Something went wrong. Please try again later.",
    ],
    [
      "a refusal that names no field with a text",
      () => refuse(422, "invalid_request", { fields: ["remember_me"] }),
      "Something went wrong. Please try again later.",
    ],
  ])("%s", async (_case, answer, text) => {
    answerSignIn(answer)
    await signIn(anna)

    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toBe(text)
    expect(alert.compareDocumentPosition(field("Email address"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(field("Password")).toBeValid()
    expectKept(anna)
    // Nothing is repeated by itself
    expect(sent).toHaveLength(1)
  })
})

test("a double press sends one request, and the person can send again after a refusal", async () => {
  let refuseNow = () => {}
  const held = new Promise<void>((resolve) => {
    refuseNow = resolve
  })
  answerSignIn(async () => {
    await held
    return refuse(401, "wrong_email_or_password")
  })
  const user = await fillIn(anna)

  // At once: the second press comes before the button is drawn as disabled
  fireEvent.click(submitButton())
  fireEvent.click(submitButton())
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(submitButton()).toHaveAttribute("aria-disabled", "true")
  await user.type(field("Email address"), "{Enter}")

  refuseNow()
  await screen.findByRole("alert")
  expect(sent).toHaveLength(1)

  await user.click(submitButton())
  await waitFor(() => expect(sent).toHaveLength(2))
})

describe("the notice says why the person is here", () => {
  test.each<[SignInRecord, string]>([
    [
      {
        reason: "session_ended",
        returnTo: "/",
        personId: "anna",
        shownAt: Date.now(),
      },
      "Your session has ended. Please sign in again.",
    ],
    [
      { reason: "confirmation_link", returnTo: "/confirm-email?token=secret" },
      "Sign in to confirm your email.",
    ],
    [
      { reason: "password_reset" },
      "Password changed. Sign in with your new password.",
    ],
  ])("$reason", async (record, text) => {
    saveSignInRecord(record)
    renderWithApi(<SignInForm />)

    const notice = screen.getByRole("status")
    expect(notice.textContent).toBe(text)
    // A screen reader reads out the title with the notice
    const title = screen.getByRole("heading", { name: "Sign in" })
    expect(title).toHaveFocus()
    expect(title).toHaveAccessibleDescription(text)
    expect(notice.compareDocumentPosition(field("Email address"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
  })

  test.each([
    ["nothing", null],
    ["not JSON", "{"],
    ["an unknown reason", '{"reason":"other","returnTo":"/"}'],
  ])("no notice when the tab has stored %s", (_case, stored) => {
    if (stored) sessionStorage.setItem("sign-in-record", stored)
    renderWithApi(<SignInForm />)

    expect(field("Email address")).toBeVisible()
    expect(screen.queryByRole("status")).toBeNull()
  })

  test("an error above the form takes its place", async () => {
    saveSignInRecord({ reason: "password_reset" })
    answerSignIn(() => refuse(429, "too_many_attempts", { retry_after: 60 }))
    await signIn(anna)

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Too many attempts. Try again in 1 minute, or reset your password."
    )
    expect(screen.queryByRole("status")).toBeNull()
  })

  test("it does not come back while the form is sent again", async () => {
    saveSignInRecord({ reason: "password_reset" })
    answerSignIn(() => refuse(429, "too_many_attempts", { retry_after: 60 }))
    const user = await signIn(anna)
    await screen.findByRole("alert")

    answerSignIn(() => new Promise<never>(() => {}))
    await user.click(submitButton())
    await waitFor(() => expect(sent).toHaveLength(2))
    expect(screen.queryByRole("alert")).toBeNull()
    expect(screen.queryByRole("status")).toBeNull()
  })
})
