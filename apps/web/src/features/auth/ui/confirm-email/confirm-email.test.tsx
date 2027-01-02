import { fireEvent, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { StrictMode } from "react"
import { beforeEach, expect, test } from "vitest"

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

import { ConfirmEmailReminder } from "../confirm-email-reminder/confirm-email-reminder"
import { SignedInOnly } from "../session-guards/signed-in-only"
import { ConfirmEmail } from "./confirm-email"

const anna = createTestPerson()

type Answer = () => Response | Promise<Response>

// Whether the API has Anna's email as confirmed
let isConfirmed = false
let confirmations: unknown[] = []
beforeEach(() => {
  isConfirmed = false
  confirmations = []
  sessionStorage.clear()
  answerPerson()
})

const answerPerson = () =>
  server.use(
    http.get(apiUrl("/me"), () =>
      HttpResponse.json({ ...anna, email_confirmed: isConfirmed })
    )
  )

const answerMessage = (answer: Answer) =>
  server.use(http.post(apiUrl("/auth/confirmation-message"), answer))

function answerConfirmation(answer: Answer) {
  server.use(
    http.post(apiUrl("/auth/confirm-email"), async ({ request }) => {
      confirmations.push(await request.json())
      return answer()
    })
  )
}

function hold() {
  let release = () => {}
  const released = new Promise<void>((resolve) => {
    release = resolve
  })
  return { released, release }
}

// As on the page, and with the repeated effects of development
const openLink = (token = "secret") =>
  renderWithApi(
    <StrictMode>
      <SignedInOnly signInReason="confirmation_link">
        <ConfirmEmail token={token} />
      </SignedInOnly>
    </StrictMode>
  )

const findTitle = (name: string) => screen.findByRole("heading", { name })
const sendAgain = () =>
  screen.queryByRole("button", { name: "Send a new link" })
const expectWayToApp = () =>
  expect(
    screen.getByRole("link", { name: "Go to InvoiceFlow" })
  ).toHaveAttribute("href", "/")

// At once: the second press comes before the button is drawn as disabled
function pressTwice(name: string) {
  const button = screen.getByRole("button", { name })
  fireEvent.click(button)
  fireEvent.click(button)
}

test("shows the progress and then that the email is confirmed, with one request", async () => {
  const { released, release } = hold()
  answerConfirmation(async () => {
    await released
    isConfirmed = true
    return noContent()
  })
  openLink()

  expect(await findTitle("Confirming your email")).toBeVisible()
  release()

  expect(await findTitle("Email confirmed")).toHaveFocus()
  expect(
    screen.getByText("You can now upload invoices and invite people.")
  ).toBeVisible()
  expectWayToApp()
  expect(confirmations).toEqual([{ token: "secret" }])
})

test("after the confirmation nothing reminds of it, even if the person cannot be read again", async () => {
  let failedReads = 0
  answerConfirmation(() => {
    server.use(
      http.get(apiUrl("/me"), () => {
        failedReads += 1
        return HttpResponse.error()
      })
    )
    return noContent()
  })
  renderWithApi(
    <SignedInOnly signInReason="confirmation_link">
      <ConfirmEmail token="secret" />
      <ConfirmEmailReminder />
    </SignedInOnly>
  )

  expect(await findTitle("Email confirmed")).toBeVisible()
  await waitFor(() => expect(failedReads).toBe(1))
  expect(screen.queryByRole("region")).toBeNull()
})

test("a used link of a confirmed person: the email is already confirmed", async () => {
  // Confirmed since the page asked who is signed in, such as in another tab
  answerConfirmation(() => {
    isConfirmed = true
    return refuse(410, "link_expired")
  })
  openLink()

  expect(await findTitle("Your email is already confirmed")).toHaveFocus()
  expectWayToApp()
  expect(sendAgain()).toBeNull()
})

test("a link for another account says so and offers the way to the app", async () => {
  answerConfirmation(() => refuse(403, "link_for_another_account"))
  openLink()

  expect(await findTitle("This link is for a different account")).toHaveFocus()
  expectWayToApp()
  expect(sendAgain()).toBeNull()
})

const noAnswer = "Could not reach the server. Please try again."

test.each([
  ["no answer", () => HttpResponse.error(), noAnswer],
  [
    "a failure of the API",
    () => HttpResponse.json(null, { status: 500 }),
    "Something went wrong. Please try again later.",
  ],
])(
  "%s: a message, and the request is repeated only by the person",
  async (_case, answer, text) => {
    answerConfirmation(answer)
    openLink()
    expect((await screen.findByRole("alert")).textContent).toBe(text)
    expect(await findTitle("Confirming your email")).toHaveFocus()
    expect(confirmations).toHaveLength(1)

    answerConfirmation(() => noContent())
    pressTwice("Try again")
    expect(await findTitle("Email confirmed")).toBeVisible()
    expect(confirmations).toHaveLength(2)
  }
)

test("a dead link when the server then does not say whether the email is confirmed", async () => {
  answerConfirmation(() => {
    server.use(http.get(apiUrl("/me"), () => HttpResponse.error()))
    return refuse(410, "link_expired")
  })
  openLink()
  await waitFor(() => expect(confirmations).toHaveLength(1))
  expect(await findTitle("Confirming your email")).toBeVisible()
  expect(screen.queryByText("This link no longer works")).toBeNull()

  // After two more attempts, 3 seconds in all
  const alert = await screen.findByRole("alert", {}, { timeout: 4500 })
  expect(alert.textContent).toBe(noAnswer)

  isConfirmed = true
  answerPerson()
  answerConfirmation(() => refuse(410, "link_expired"))
  await userEvent.click(screen.getByRole("button", { name: "Try again" }))
  expect(await findTitle("Your email is already confirmed")).toBeVisible()
}, 10_000)

async function openDeadLink() {
  answerConfirmation(() => refuse(410, "link_expired"))
  openLink()
  expect(await findTitle("This link no longer works")).toHaveFocus()
  expect(
    screen.getByText("This link has expired or has already been used.")
  ).toBeVisible()
}

test("a dead link: a new one is sent once, and the page says where and for how long", async () => {
  let sent = 0
  answerMessage(() => {
    sent += 1
    return noContent()
  })
  await openDeadLink()
  pressTwice("Send a new link")

  expect(await findTitle("Check your email")).toHaveFocus()
  expect(
    screen.getByText(
      (_text, element) =>
        element?.tagName === "P" &&
        element.textContent ===
          "We sent a new link to anna@example.com. It works for 24 hours."
    )
  ).toBeVisible()
  expectWayToApp()
  expect(sent).toBe(1)
})

test.each([
  [
    "too soon",
    () => refuse(429, "too_many_attempts", { retry_after: 55 }),
    "Too many attempts. Try again in 1 minute.",
  ],
  ["no answer", () => HttpResponse.error(), noAnswer],
])(
  "a new link, %s: the message is on the same page, and the person can try again",
  async (_case, answer, text) => {
    let sent = 0
    answerMessage(() => {
      sent += 1
      return answer()
    })
    await openDeadLink()
    pressTwice("Send a new link")

    expect((await screen.findByRole("alert")).textContent).toBe(text)
    expect(await findTitle("This link no longer works")).toBeVisible()
    expect(sent).toBe(1)

    answerMessage(() => noContent())
    await userEvent.click(sendAgain()!)
    expect(await findTitle("Check your email")).toBeVisible()
  }
)

test("an address without a token is a dead link, and nothing is sent", async () => {
  answerConfirmation(() => noContent())
  openLink("")

  expect(await findTitle("This link no longer works")).toBeVisible()
  expect(sendAgain()).toBeVisible()
  expect(confirmations).toEqual([])
})

test("an address without a token, with a confirmed email", async () => {
  isConfirmed = true
  openLink("")

  expect(await findTitle("Your email is already confirmed")).toBeVisible()
  expect(sendAgain()).toBeNull()
})
