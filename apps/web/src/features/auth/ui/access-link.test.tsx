import { cleanup, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"

import { renderWithApi } from "@shared/api/test-render"
import { apiUrl, http, refuse, server } from "@shared/api/test-server"

import { RequestPasswordReset } from "./request-password-reset/request-password-reset"
import { SignInForm } from "./sign-in-form/sign-in-form"
import { SignUpForm } from "./sign-up-form/sign-up-form"

const email = () => screen.getByLabelText("Email address")
const link = (name: string) => screen.getByRole("link", { name })

const pages = {
  "/sign-in": <SignInForm />,
  "/sign-up": <SignUpForm />,
  "/request-password-reset": <RequestPasswordReset />,
}

// Opening the other page is checked in Playwright: here its form is drawn instead
async function follow(name: string, address: keyof typeof pages) {
  expect(link(name)).toHaveAttribute("href", address)
  link(name).addEventListener("click", (event) => event.preventDefault())
  await userEvent.click(link(name))
  cleanup()
  renderWithApi(pages[address])
}

test("the forms link to each other, and the typed email goes along", async () => {
  renderWithApi(<SignUpForm />)
  expect(email()).toHaveValue("")
  await userEvent.type(email(), "anna@example.com")
  await follow("Already have an account? Sign in", "/sign-in")

  expect(email()).toHaveValue("anna@example.com")
  await userEvent.clear(email())
  await userEvent.type(email(), "maria@example.com")
  await follow("New to InvoiceFlow? Sign up free", "/sign-up")

  expect(email()).toHaveValue("maria@example.com")
})

test("the email typed at sign-in goes along to the reset request and back", async () => {
  renderWithApi(<SignInForm />)
  await userEvent.clear(email())
  await userEvent.type(email(), "forgetful@example.com")
  await follow("Forgot password?", "/request-password-reset")

  expect(email()).toHaveValue("forgetful@example.com")
  await userEvent.clear(email())
  await userEvent.type(email(), "other@example.com")
  await follow("Back to sign in", "/sign-in")

  expect(email()).toHaveValue("other@example.com")
})

test.each([
  ["with a known wait", 2550, "Try again in 43 minutes, or"],
  ["without one", null, "Please try again later, or"],
])(
  "a block at sign-in offers to reset the password, %s",
  async (_case, retry_after, text) => {
    server.use(
      http.post(apiUrl("/auth/sign-in"), () =>
        refuse(429, "too_many_attempts", { retry_after })
      )
    )
    renderWithApi(<SignInForm />)
    await userEvent.clear(email())
    await userEvent.type(email(), "blocked@example.com")
    await userEvent.type(screen.getByLabelText("Password"), "quiet-river-41")
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }))

    expect((await screen.findByRole("alert")).textContent).toBe(
      `Too many attempts. ${text} reset your password.`
    )
    await follow("reset your password", "/request-password-reset")
    expect(email()).toHaveValue("blocked@example.com")
  }
)

test.each([
  ["Sign in", "/sign-in"],
  ["reset your password", "/request-password-reset"],
] as const)(
  "a taken email goes along with the link: %s",
  async (name, address) => {
    server.use(
      http.post(apiUrl("/auth/sign-up"), () => refuse(409, "email_taken"))
    )
    renderWithApi(<SignUpForm />)
    await userEvent.clear(email())
    await userEvent.type(email(), "taken@example.com")
    await userEvent.type(screen.getByLabelText("Full name"), "Anna Park")
    await userEvent.type(screen.getByLabelText("Password"), "quiet-river-41")
    await userEvent.click(screen.getByRole("button", { name: "Sign up free" }))

    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toBe(
      "This email already has an account. Sign in or reset your password."
    )
    const offer = within(alert).getByRole("link", { name })
    expect(offer).toHaveAttribute("href", address)
    offer.addEventListener("click", (event) => event.preventDefault())
    await userEvent.click(offer)
    cleanup()

    renderWithApi(pages[address])
    expect(email()).toHaveValue("taken@example.com")
  }
)
