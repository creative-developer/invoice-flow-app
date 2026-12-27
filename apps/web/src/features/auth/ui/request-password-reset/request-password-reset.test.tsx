import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, test } from "vitest"

import { renderWithApi } from "@shared/api/test-render"
import {
  apiUrl,
  http,
  HttpResponse,
  noContent,
  refuse,
  server,
} from "@shared/api/test-server"

import { RequestPasswordReset } from "./request-password-reset"

const ANNA = "anna@example.com"

let sent: unknown[] = []
beforeEach(() => {
  sent = []
})

function answerRequest(answer: () => Response | Promise<Response>) {
  server.use(
    http.post(apiUrl("/auth/request-password-reset"), async ({ request }) => {
      sent.push(await request.json())
      return answer()
    })
  )
}

const email = () => screen.getByLabelText("Email address")
const submitButton = () =>
  screen.getByRole("button", { name: "Send reset link" })
const heading = () => screen.getByRole("heading")

async function askForLink(address: string) {
  const user = userEvent.setup()
  renderWithApi(<RequestPasswordReset />)
  if (address) await user.type(email(), address)
  await user.click(submitButton())
  return user
}

test("a password manager recognises the field", () => {
  renderWithApi(<RequestPasswordReset />)

  expect(heading()).toHaveTextContent("Reset password")
  expect(email()).toHaveAttribute("autocomplete", "email")
  expect(email()).toHaveAttribute("type", "email")
})

test("the answer does not say whether the email has an account", async () => {
  answerRequest(noContent)
  await askForLink(ANNA)

  await waitFor(() => expect(heading()).toHaveTextContent("Check your email"))
  expect(sent).toEqual([{ email: ANNA }])
  expect(heading()).toHaveFocus()
  expect(heading()).toHaveAccessibleDescription(
    "If anna@example.com has an account, we sent a link. It works for 1 hour."
  )
  expect(screen.getByText(/^Nothing arrived/)).toHaveTextContent(
    "Nothing arrived? Check your spam folder or try again."
  )
  expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute(
    "href",
    "/sign-in"
  )
})

test("try again returns to the form with the email kept", async () => {
  answerRequest(noContent)
  const user = await askForLink(ANNA)
  await user.click(await screen.findByRole("button", { name: "try again" }))

  expect(heading()).toHaveTextContent("Reset password")
  expect(heading()).toHaveFocus()
  expect(email()).toHaveValue(ANNA)
  // Going back sends nothing by itself
  expect(sent).toHaveLength(1)

  await user.click(submitButton())
  await waitFor(() => expect(heading()).toHaveTextContent("Check your email"))
  expect(sent).toEqual([{ email: ANNA }, { email: ANNA }])
})

test.each([
  ["no email", ""],
  ["a malformed email", "anna@"],
])("%s sends nothing", async (_case, address) => {
  answerRequest(noContent)
  await askForLink(address)

  const text = "Enter a valid email address."
  expect(await screen.findByRole("alert")).toHaveTextContent(text)
  expect(email()).toBeInvalid()
  expect(email()).toHaveAccessibleDescription(text)
  expect(email()).toHaveFocus()
  expect(email()).toHaveValue(address)
  expect(sent).toEqual([])
})

test("invalid_request is told under the email", async () => {
  answerRequest(() => refuse(422, "invalid_request", { fields: ["email"] }))
  await askForLink(ANNA)

  await waitFor(() =>
    expect(email()).toHaveAccessibleDescription("Enter a valid email address.")
  )
  expect(email()).toHaveFocus()
  expect(email()).toHaveValue(ANNA)
})

describe("any other failure appears above the form", () => {
  test.each([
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
      "a refusal of the page's address",
      () => refuse(403, "foreign_origin"),
      "Something went wrong. Please try again later.",
    ],
  ])("%s", async (_case, answer, text) => {
    answerRequest(answer)
    await askForLink(ANNA)

    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toBe(text)
    expect(alert.compareDocumentPosition(email())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(email()).toHaveValue(ANNA)
    // Nothing is repeated by itself
    expect(sent).toHaveLength(1)
  })
})

test("a double press sends one request, and the person can send again after a failure", async () => {
  let failNow = () => {}
  const held = new Promise<void>((resolve) => {
    failNow = resolve
  })
  answerRequest(async () => {
    await held
    return HttpResponse.error()
  })
  const user = userEvent.setup()
  renderWithApi(<RequestPasswordReset />)
  await user.type(email(), ANNA)

  // At once: the second press comes before the button is drawn as disabled
  fireEvent.click(submitButton())
  fireEvent.click(submitButton())
  await waitFor(() => expect(sent).toHaveLength(1))
  expect(submitButton()).toHaveAttribute("aria-disabled", "true")

  failNow()
  await screen.findByRole("alert")
  expect(sent).toHaveLength(1)

  await user.click(submitButton())
  await waitFor(() => expect(sent).toHaveLength(2))
})
