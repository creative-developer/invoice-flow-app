import { cleanup, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, test } from "vitest"

import { renderWithApi } from "@shared/api/test-render"
import { apiUrl, http, refuse, server } from "@shared/api/test-server"

import { SignInForm } from "./sign-in-form/sign-in-form"
import { SignUpForm } from "./sign-up-form/sign-up-form"

const email = () => screen.getByLabelText("Email address")
const link = (name: string) => screen.getByRole("link", { name })

// Opening the other page is checked in Playwright: here its form is drawn instead
async function follow(name: string, address: string) {
  expect(link(name)).toHaveAttribute("href", address)
  link(name).addEventListener("click", (event) => event.preventDefault())
  await userEvent.click(link(name))
  cleanup()
  renderWithApi(address === "/sign-in" ? <SignInForm /> : <SignUpForm />)
}

test("the forms link to each other, and the typed email goes along", async () => {
  renderWithApi(<SignUpForm />)
  expect(email()).toHaveValue("")
  await userEvent.type(email(), "anna@example.com")
  await follow("Sign in", "/sign-in")

  expect(email()).toHaveValue("anna@example.com")
  await userEvent.clear(email())
  await userEvent.type(email(), "maria@example.com")
  await follow("Sign up free", "/sign-up")

  expect(email()).toHaveValue("maria@example.com")
})

test("a taken email offers to sign in with it", async () => {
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
  expect(alert).toHaveTextContent(
    "This email already has an account. Sign in or reset your password."
  )
  const offer = alert.querySelector("a")!
  expect(offer).toHaveTextContent("Sign in")
  expect(offer).toHaveAttribute("href", "/sign-in")
  offer.addEventListener("click", (event) => event.preventDefault())
  await userEvent.click(offer)
  cleanup()

  renderWithApi(<SignInForm />)
  expect(email()).toHaveValue("taken@example.com")
})
