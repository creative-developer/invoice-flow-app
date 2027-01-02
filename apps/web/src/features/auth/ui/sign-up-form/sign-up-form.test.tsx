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

import { SignUpForm } from "./sign-up-form"

const anna = {
  name: "Anna Park",
  email: "anna@example.com",
  password: "quiet-river-41",
}

let sent: unknown[] = []
beforeEach(() => {
  sent = []
})

function answerSignUp(answer: () => Response | Promise<Response>) {
  server.use(
    http.post(apiUrl("/auth/sign-up"), async ({ request }) => {
      sent.push(await request.json())
      return answer()
    })
  )
}

const field = (label: string) => screen.getByLabelText(label)
const submitButton = () => screen.getByRole("button", { name: "Sign up free" })

async function fillIn(values: Partial<typeof anna>) {
  const user = userEvent.setup()
  renderWithApi(<SignUpForm />)
  if (values.name) await user.type(field("Full name"), values.name)
  if (values.email) await user.type(field("Email address"), values.email)
  if (values.password) await user.type(field("Password"), values.password)
  return user
}

async function signUp(values: Partial<typeof anna>) {
  const user = await fillIn(values)
  await user.click(submitButton())
  return user
}

function expectKept(values: typeof anna) {
  expect(field("Full name")).toHaveValue(values.name)
  expect(field("Email address")).toHaveValue(values.email)
  expect(field("Password")).toHaveValue(values.password)
}

test("the password rule is shown before anything is sent", async () => {
  await fillIn({})

  expect(field("Password")).toHaveAccessibleDescription(
    "Use at least 8 characters."
  )
  expect(field("Password")).toBeValid()
})

test("a password manager recognises the fields", async () => {
  await fillIn({})

  expect(field("Full name")).toHaveAttribute("autocomplete", "name")
  expect(field("Email address")).toHaveAttribute("autocomplete", "email")
  expect(field("Email address")).toHaveAttribute("type", "email")
  expect(field("Password")).toHaveAttribute("autocomplete", "new-password")
  expect(field("Password")).toHaveAttribute("type", "password")
})

test("the password can be shown and hidden", async () => {
  const user = await fillIn({ password: anna.password })

  await user.click(screen.getByRole("button", { name: "Show password" }))
  expect(field("Password")).toHaveAttribute("type", "text")

  await user.click(screen.getByRole("button", { name: "Hide password" }))
  expect(field("Password")).toHaveAttribute("type", "password")
  expect(sent).toEqual([])
})

describe("an invalid form sends nothing", () => {
  test.each([
    ["no name", { name: "" }, "Full name", "Enter your name."],
    ["only spaces", { name: "   " }, "Full name", "Enter your name."],
    [
      "a long name",
      { name: "A".repeat(256) },
      "Full name",
      "Use at most 255 characters.",
    ],
    [
      "a malformed email",
      { email: "anna@" },
      "Email address",
      "Enter a valid email address.",
    ],
    [
      "a short password",
      { password: "1234567" },
      "Password",
      "Use at least 8 characters.",
    ],
  ])("%s", async (_case, wrong, label, text) => {
    answerSignUp(() => HttpResponse.error())
    await signUp({ ...anna, ...wrong })

    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    expect(field(label)).toBeInvalid()
    expect(field(label)).toHaveAccessibleDescription(text)
    expect(field(label)).toHaveFocus()
    expectKept({ ...anna, ...wrong })
    expect(sent).toEqual([])
  })
})

test("a tab in a pasted name is sent as a space", async () => {
  answerSignUp(() => HttpResponse.error())
  const user = await fillIn({ ...anna, name: "" })
  await user.click(field("Full name"))
  await user.paste("Anna\tPark")
  await user.click(submitButton())

  await waitFor(() => expect(sent).toEqual([anna]))
})

describe("a refusal that belongs to a field appears under it", () => {
  test.each([
    [
      "email_taken",
      409,
      "Email address",
      "This email already has an account. Sign in or reset your password.",
    ],
    [
      "disposable_email",
      422,
      "Email address",
      "Please use a permanent email address. If this one is permanent, write to support@invoiceflow.example.",
    ],
    ["password_too_short", 422, "Password", "Use at least 8 characters."],
    ["password_too_long", 422, "Password", "Use at most 128 characters."],
    [
      "password_too_common",
      422,
      "Password",
      "This password is too common. Choose a less predictable one.",
    ],
  ] as const)("%s", async (code, status, label, text) => {
    answerSignUp(() => refuse(status, code))
    await signUp(anna)

    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    expect(field(label)).toBeInvalid()
    expect(field(label).getAttribute("aria-describedby")).toContain(
      screen.getByRole("alert").id
    )
    expect(field(label)).toHaveFocus()
    expectKept(anna)
    expect(sent).toEqual([anna])
  })

  test("invalid_request, under each field it names", async () => {
    answerSignUp(() =>
      refuse(422, "invalid_request", { fields: ["name", "email"] })
    )
    await signUp(anna)

    await waitFor(() =>
      expect(field("Full name")).toHaveAccessibleDescription("Enter your name.")
    )
    expect(field("Email address")).toHaveAccessibleDescription(
      "Enter a valid email address."
    )
    expect(field("Password")).toBeValid()
    expect(field("Full name")).toHaveFocus()
    expectKept(anna)
  })
})

test("the support address can be written to", async () => {
  answerSignUp(() => refuse(422, "disposable_email"))
  await signUp(anna)

  expect(
    await screen.findByRole("link", { name: "support@invoiceflow.example" })
  ).toHaveAttribute("href", "mailto:support@invoiceflow.example")
})

test("the reason of a refusal takes the place of the password rule", async () => {
  answerSignUp(() => refuse(422, "password_too_common"))
  await signUp(anna)

  await screen.findByRole("alert")
  expect(field("Password")).toHaveAccessibleDescription(
    "This password is too common. Choose a less predictable one."
  )
})

describe("any other failure appears above the form", () => {
  test.each([
    [
      "too many attempts",
      () => refuse(429, "too_many_attempts", { retry_after: 2550 }),
      "Too many attempts. Try again in 43 minutes.",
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
      "a refusal that names no field of the form",
      () => refuse(422, "invalid_request", { fields: ["other"] }),
      "Something went wrong. Please try again later.",
    ],
  ])("%s", async (_case, answer, text) => {
    answerSignUp(answer)
    await signUp(anna)

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(text)
    expect(alert.compareDocumentPosition(field("Full name"))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(field("Email address")).toBeValid()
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
  answerSignUp(async () => {
    await held
    return refuse(409, "email_taken")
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
