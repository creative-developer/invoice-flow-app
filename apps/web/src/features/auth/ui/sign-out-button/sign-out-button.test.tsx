import { fireEvent, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, expect, test } from "vitest"

import { renderWithApi } from "@shared/api/test-render"
import {
  apiUrl,
  http,
  HttpResponse,
  refuse,
  server,
} from "@shared/api/test-server"

import { SignOutButton } from "./sign-out-button"

const failed = "Could not sign you out. Please try again."

let sent = 0
beforeEach(() => {
  sent = 0
})

function answerSignOut(answer: () => Response | Promise<Response>) {
  server.use(
    http.post(apiUrl("/auth/sign-out"), () => {
      sent += 1
      return answer()
    })
  )
}

const button = (name: string) =>
  within(screen.getByRole("alertdialog")).getByRole("button", { name })

async function openDialog() {
  renderWithApi(<SignOutButton />)
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }))
}

test("asks first, and Cancel sends nothing", async () => {
  await openDialog()

  const dialog = screen.getByRole("alertdialog", { name: "Sign out?" })
  expect(dialog).toHaveAccessibleDescription(
    "You will need your email and password to sign in again."
  )
  await userEvent.click(button("Cancel"))

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  expect(screen.getByRole("button", { name: "Sign out" })).toHaveFocus()
  expect(sent).toBe(0)
})

test.each([
  ["no answer", () => HttpResponse.error()],
  ["a failure of the API", () => HttpResponse.json(null, { status: 500 })],
  ["a refusal", () => refuse(403, "foreign_origin")],
])(
  "%s: the dialog stays with a message, and the person can try again",
  async (_case, answer) => {
    answerSignOut(answer)
    await openDialog()
    await userEvent.click(button("Sign out"))

    expect((await screen.findByRole("alert")).textContent).toBe(failed)
    expect(screen.getByRole("alertdialog")).toBeVisible()
    // Nothing is repeated by itself
    expect(sent).toBe(1)

    await userEvent.click(button("Sign out"))
    await waitFor(() => expect(sent).toBe(2))
    expect((await screen.findByRole("alert")).textContent).toBe(failed)
  }
)

test("the message is gone when the dialog is opened again", async () => {
  answerSignOut(() => HttpResponse.error())
  await openDialog()
  await userEvent.click(button("Sign out"))
  await screen.findByRole("alert")

  await userEvent.click(button("Cancel"))
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull())
  await userEvent.click(screen.getByRole("button", { name: "Sign out" }))

  expect(screen.getByRole("alertdialog")).toBeVisible()
  expect(screen.queryByRole("alert")).toBeNull()
})

test("a double press sends one request, and the dialog waits for the answer", async () => {
  let answerNow = () => {}
  const held = new Promise<void>((resolve) => {
    answerNow = resolve
  })
  answerSignOut(async () => {
    await held
    return HttpResponse.error()
  })
  await openDialog()

  // At once: the second press comes before the button is drawn as disabled
  const signOut = button("Sign out")
  fireEvent.click(signOut)
  fireEvent.click(signOut)
  await waitFor(() => expect(sent).toBe(1))
  expect(signOut).toHaveAttribute("aria-disabled", "true")

  // Closed now, it would look as if the sign-out had been canceled
  await userEvent.keyboard("{Escape}")
  await userEvent.click(button("Cancel"))
  expect(screen.getByRole("alertdialog")).toBeVisible()

  answerNow()
  await screen.findByRole("alert")
  expect(sent).toBe(1)
})
