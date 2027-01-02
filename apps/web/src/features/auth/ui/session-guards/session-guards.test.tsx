import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { isLeaving, leaveTo, rememberSignOut } from "@shared/api/session"
import { createTestPerson } from "@shared/api/test-person"
import { renderWithApi } from "@shared/api/test-render"
import {
  apiUrl,
  http,
  HttpResponse,
  refuse,
  server,
} from "@shared/api/test-server"

import {
  getSignInRecord,
  saveSignInRecord,
} from "../../model/helpers/sign-in-record"
import { ConfirmEmail } from "../confirm-email/confirm-email"
import { GuestsOnly } from "./guests-only"
import { SignedInOnly } from "./signed-in-only"

// jsdom cannot open another page. As in the app, once the page is leaving it stays so
vi.mock(import("@shared/api/session"), async (importOriginal) => ({
  ...(await importOriginal()),
  leaveTo: vi.fn(),
  isLeaving: vi.fn(),
}))

beforeEach(() => {
  sessionStorage.clear()
  localStorage.clear()
  vi.mocked(isLeaving).mockReturnValue(false)
  vi.mocked(leaveTo)
    .mockReset()
    .mockImplementation(() => {
      vi.mocked(isLeaving).mockReturnValue(true)
    })
})

const anna = createTestPerson()

const answerMe = (answer: () => Response | Promise<Response>) =>
  server.use(http.get(apiUrl("/me"), answer))

// Leaving the page itself is checked in Playwright: jsdom cannot open another page
test.each([
  ["a page of the app", SignedInOnly],
  ["a page for guests", GuestsOnly],
])(
  "%s: when the server does not answer, a message and Try again",
  async (_case, Guard) => {
    answerMe(() => HttpResponse.error())
    renderWithApi(
      <Guard>
        <h1>The page</h1>
      </Guard>
    )
    expect(screen.getByRole("status")).toHaveTextContent("Loading")

    // After two more attempts, 3 seconds in all
    const alert = await screen.findByRole("alert", {}, { timeout: 4500 })
    expect(alert).toHaveTextContent(
      "Could not reach the server. Please try again."
    )
    expect(screen.queryByText("The page")).toBeNull()

    const { promise: held, resolve: release } = Promise.withResolvers<void>()
    answerMe(async () => {
      await held
      return Guard === SignedInOnly
        ? HttpResponse.json(anna)
        : refuse(401, "not_signed_in")
    })
    if (Guard === GuestsOnly) {
      server.use(
        http.post(apiUrl("/auth/refresh"), () => refuse(401, "not_signed_in"))
      )
    }
    const button = screen.getByRole("button", { name: "Try again" })
    button.focus()
    fireEvent.click(button)
    // The button stays while the check runs, and then a keyboard goes on from the title
    await waitFor(() => expect(button).toHaveAttribute("aria-disabled", "true"))
    expect(button).toHaveFocus()
    release()
    expect(await screen.findByText("The page")).toHaveFocus()
  },
  10_000
)

const refuseSession = () => {
  answerMe(() => refuse(401, "not_signed_in"))
  server.use(
    http.post(apiUrl("/auth/refresh"), () => refuse(401, "not_signed_in"))
  )
}

const returnToTab = () =>
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

describe("the page of a confirmation link, when the session goes", () => {
  const openLink = (answer: () => Response) => {
    answerMe(() => HttpResponse.json(anna))
    server.use(http.post(apiUrl("/auth/confirm-email"), answer))
    renderWithApi(
      <SignedInOnly signInReason="confirmation_link">
        <ConfirmEmail token="secret" />
      </SignedInOnly>
    )
  }

  test.each([
    [
      "a link for another account",
      () => refuse(403, "link_for_another_account"),
      "This link is for a different account",
    ],
    ["no answer", () => HttpResponse.error(), "Confirming your email"],
  ])(
    "%s: its holder can still sign in and use it",
    async (_case, answer, title) => {
      openLink(answer)
      if (title === "Confirming your email") await screen.findByRole("alert")
      expect(await screen.findByRole("heading", { name: title })).toBeVisible()

      // In another tab: this one loads again, and finds nobody
      cleanup()
      await wait(2)
      rememberSignOut()
      refuseSession()
      renderWithApi(
        <SignedInOnly signInReason="confirmation_link">The page</SignedInOnly>
      )
      await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"))
      expect(getSignInRecord()).toEqual({
        reason: "confirmation_link",
        returnTo: "/",
      })
    }
  )

  test("a dead link: requests refused together tell of an ended session", async () => {
    openLink(() => refuse(410, "link_expired"))
    const button = await screen.findByRole("button", {
      name: "Send a new link",
    })
    refuseSession()
    server.use(
      http.post(apiUrl("/auth/confirmation-message"), () =>
        refuse(401, "not_signed_in")
      )
    )
    returnToTab()
    fireEvent.click(button)

    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"))
    await wait(100)
    expect(getSignInRecord()).toMatchObject({
      reason: "session_ended",
      personId: anna.id,
    })
  })
})

describe("an answer that comes while the next page is loading", () => {
  beforeEach(() => {
    vi.mocked(isLeaving).mockReturnValue(true)
    answerMe(() => HttpResponse.json(anna))
  })

  test("leaves the way back for that page", async () => {
    saveSignInRecord({
      reason: "session_ended",
      returnTo: "/?page=2",
      personId: anna.id,
      shownAt: Date.now(),
    })
    renderWithApi(<GuestsOnly>The form</GuestsOnly>)
    await wait(100)
    expect(getSignInRecord()).toMatchObject({ returnTo: "/?page=2" })
  })

  test("does not count as a session after a sign-out", async () => {
    renderWithApi(<SignedInOnly>The page</SignedInOnly>)
    expect(await screen.findByText("The page")).toBeVisible()
    expect(sessionStorage).toHaveLength(0)
  })
})
