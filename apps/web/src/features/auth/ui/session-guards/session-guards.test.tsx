import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"

import { renderWithApi } from "@shared/api/test-render"
import {
  apiUrl,
  http,
  HttpResponse,
  refuse,
  server,
} from "@shared/api/test-server"

import { GuestsOnly } from "./guests-only"
import { SignedInOnly } from "./signed-in-only"

const anna = {
  id: "0b0e7a52-3f0e-4c3b-8f0f-2f3f0d3f5a11",
  name: "Anna Park",
  email: "anna@example.com",
  email_confirmed: false,
  workspaces: [],
}

const answerMe = (answer: () => Response) =>
  server.use(http.get(apiUrl("/me"), answer))

// Leaving the page itself is checked in Playwright: jsdom cannot open another page
test.each([
  ["a page of the app", SignedInOnly],
  ["a page for guests", GuestsOnly],
])(
  "%s: when the server does not answer, a message and Try again",
  async (_case, Guard) => {
    answerMe(() => HttpResponse.error())
    renderWithApi(<Guard>The page</Guard>)
    expect(screen.getByRole("status")).toHaveTextContent("Loading")

    // After two more attempts, 3 seconds in all
    const alert = await screen.findByRole("alert", {}, { timeout: 4500 })
    expect(alert).toHaveTextContent(
      "Could not reach the server. Please try again."
    )
    expect(screen.queryByText("The page")).toBeNull()

    if (Guard === SignedInOnly) answerMe(() => HttpResponse.json(anna))
    else {
      answerMe(() => refuse(401, "not_signed_in"))
      server.use(
        http.post(apiUrl("/auth/refresh"), () => refuse(401, "not_signed_in"))
      )
    }
    await userEvent.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findByText("The page")).toBeVisible()
  },
  10_000
)
