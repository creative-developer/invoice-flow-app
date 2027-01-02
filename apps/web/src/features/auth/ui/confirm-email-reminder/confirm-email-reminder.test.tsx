import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { createTestPerson } from "@shared/api/test-person"
import { renderWithApi } from "@shared/api/test-render"
import {
  apiUrl,
  http,
  HttpResponse,
  noContent,
  refuse,
  server,
} from "@shared/api/test-server"

import { SignedInOnly } from "../session-guards/signed-in-only"
import { ConfirmEmailReminder } from "./confirm-email-reminder"

const anna = createTestPerson()

// Whether the API has Anna's email as confirmed
let isConfirmed = false
let reads = 0
let sent = 0
beforeEach(() => {
  isConfirmed = false
  reads = 0
  sent = 0
  sessionStorage.clear()
  server.use(
    http.get(apiUrl("/me"), () => {
      reads += 1
      return HttpResponse.json({ ...anna, email_confirmed: isConfirmed })
    })
  )
})

afterEach(() => {
  vi.useRealTimers()
})

const answerMessage = (answer: () => Response) =>
  server.use(
    http.post(apiUrl("/auth/confirmation-message"), () => {
      sent += 1
      return answer()
    })
  )

const returnToTab = () =>
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))

// As on the pages of the app
const openPage = () =>
  renderWithApi(
    <SignedInOnly>
      <h1>A page</h1>
      <ConfirmEmailReminder />
    </SignedInOnly>
  )

const findToast = () =>
  screen.findByRole("region", { name: "Confirm your email" })
const queryToast = () =>
  screen.queryByRole("region", { name: "Confirm your email" })

test("names the address that the link went to", async () => {
  openPage()

  expect(await findToast()).toHaveTextContent(
    "We sent a link to anna@example.com."
  )
})

test("a person with a confirmed email is not reminded", async () => {
  isConfirmed = true
  openPage()

  expect(await screen.findByRole("heading", { name: "A page" })).toBeVisible()
  expect(queryToast()).toBeNull()
})

test("goes away when the person has confirmed in another tab and returns", async () => {
  openPage()
  await findToast()

  isConfirmed = true
  returnToTab()
  await waitFor(() => expect(queryToast()).toBeNull())
  expect(screen.getByRole("heading", { name: "A page" })).toBeVisible()
})

test("stays until it is closed, and then stays away until the page loads again", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "setInterval"] })
  const { unmount } = openPage()
  await vi.waitFor(() => expect(queryToast()).toBeVisible())
  vi.advanceTimersByTime(60 * 60 * 1000)
  expect(queryToast()).toBeVisible()
  vi.useRealTimers()

  await userEvent.click(screen.getByRole("button", { name: "Close" }))
  expect(queryToast()).toBeNull()
  // The pressed button is gone, and a keyboard goes on from the page
  expect(screen.getByRole("heading", { name: "A page" })).toHaveFocus()
  // Read again, the person still has no confirmed email
  returnToTab()
  await waitFor(() => expect(reads).toBe(2))
  expect(queryToast()).toBeNull()

  unmount()
  openPage()
  expect(await findToast()).toBeVisible()
})

const sendAgain = () => screen.getByRole("button", { name: "Send again" })

// At once: the second press comes before the button is drawn as disabled
function pressTwice() {
  const button = sendAgain()
  fireEvent.click(button)
  fireEvent.click(button)
}

const querySendAgain = () =>
  screen.queryByRole("button", { name: "Send again" })

test("sends the message again, once for a double press, and then only says so", async () => {
  answerMessage(noContent)
  openPage()
  await findToast()
  sendAgain().focus()
  pressTwice()

  await waitFor(() =>
    expect(screen.getByRole("status")).toHaveTextContent(
      "Sent. Check your inbox."
    )
  )
  expect(sent).toBe(1)
  expect(querySendAgain()).toBeNull()
  // The pressed button is gone, and a keyboard goes on from the toast
  expect(queryToast()).toHaveFocus()
  await userEvent.tab()
  expect(screen.getByRole("button", { name: "Close" })).toHaveFocus()
})

test("too soon: says when to try again, and does not offer it now", async () => {
  answerMessage(() => refuse(429, "too_many_attempts", { retry_after: 55 }))
  openPage()
  await findToast()
  sendAgain().focus()
  pressTwice()

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Too many attempts. Try again in 1 minute."
  )
  expect(sent).toBe(1)
  expect(querySendAgain()).toBeNull()
  expect(queryToast()).toHaveFocus()
})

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
])(
  "%s: says so, and the message is sent again only by the person",
  async (_case, answer, text) => {
    answerMessage(answer)
    openPage()
    await findToast()
    sendAgain().focus()
    pressTwice()

    expect(await screen.findByRole("alert")).toHaveTextContent(text)
    expect(screen.queryByText("Sent.")).toBeNull()
    expect(sent).toBe(1)
    expect(sendAgain()).toHaveFocus()

    answerMessage(noContent)
    await userEvent.click(sendAgain())
    expect(await screen.findByText("Sent.")).toBeVisible()
    expect(screen.queryByRole("alert")).toBeNull()
    expect(sent).toBe(2)
  }
)
