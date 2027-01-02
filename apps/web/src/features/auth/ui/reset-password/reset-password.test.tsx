import { QueryClientProvider } from "@tanstack/react-query"
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderToString } from "react-dom/server"
import { beforeEach, describe, expect, test, vi } from "vitest"

import { createQueryClient } from "@shared/api/query-client"
import { leaveTo, rememberSignIn } from "@shared/api/session"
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

import { saveSignInRecord } from "../../model/helpers/sign-in-record"
import { GuestsOnly } from "../session-guards/guests-only"
import { SignInForm } from "../sign-in-form/sign-in-form"
import { ResetPassword } from "./reset-password"

// jsdom cannot open another page
vi.mock(import("@shared/api/session"), async (importOriginal) => ({
  ...(await importOriginal()),
  leaveTo: vi.fn(),
}))

const TOKEN = "token-from-the-link"
const PASSWORD = "loud-forest-52"
const COMMON = "This password is too common. Choose a less predictable one."

let sent: unknown[] = []
let signOuts = 0
beforeEach(() => {
  sent = []
  signOuts = 0
  sessionStorage.clear()
  localStorage.clear()
  vi.mocked(leaveTo).mockClear()
})

type Answer = () => Response | Promise<Response>

function answerReset(answer: Answer, answerSignOut: Answer = noContent) {
  server.use(
    http.post(apiUrl("/auth/reset-password"), async ({ request }) => {
      sent.push(await request.json())
      return answer()
    }),
    http.post(apiUrl("/auth/sign-out"), () => {
      signOuts += 1
      return answerSignOut()
    })
  )
}

const password = () => screen.getByLabelText("New password")
const submitButton = () => screen.getByRole("button", { name: "Save password" })
const heading = () => screen.getByRole("heading")

async function save(value: string) {
  const user = userEvent.setup()
  renderWithApi(<ResetPassword token={TOKEN} />)
  if (value) await user.type(password(), value)
  await user.click(submitButton())
  return user
}

test("the page warns about the other devices and shows the password rule", () => {
  renderWithApi(<ResetPassword token={TOKEN} />)

  expect(heading()).toHaveTextContent("Set a new password")
  const text =
    "Choose a password with at least 8 characters. You will be signed out on all devices."
  expect(screen.getByText(text)).toBeVisible()
  expect(password()).toHaveAccessibleDescription(text)
  expect(password()).toHaveAttribute("autocomplete", "new-password")
  expect(password()).toHaveAttribute("type", "password")
})

// The server sends the form, so it can be filled in before the scripts have loaded
test("what is typed while the page is loading stays, and so does the focus", async () => {
  answerReset(noContent)
  const page = (
    <QueryClientProvider client={createQueryClient()}>
      <ResetPassword token={TOKEN} />
    </QueryClientProvider>
  )
  const container = document.body.appendChild(document.createElement("div"))
  container.innerHTML = renderToString(page)
  const input = password() as HTMLInputElement
  input.focus()
  input.value = PASSWORD
  // Until then the browser would send the form itself
  expect(submitButton()).toBeDisabled()
  expect(container.querySelector("form")).toHaveAttribute("method", "post")

  render(page, { container, hydrate: true })
  expect(password()).toHaveFocus()
  expect(password()).toHaveValue(PASSWORD)
  expect(submitButton()).toBeEnabled()

  await userEvent.click(submitButton())
  await waitFor(() =>
    expect(sent).toEqual([{ token: TOKEN, new_password: PASSWORD }])
  )
})

test.each([
  ["no password", ""],
  ["a short password", "1234567"],
])("%s sends nothing", async (_case, value) => {
  answerReset(noContent)
  await save(value)

  const text = "Use at least 8 characters."
  expect(await screen.findByRole("alert")).toHaveTextContent(text)
  expect(password()).toBeInvalid()
  expect(password().getAttribute("aria-describedby")).toContain(
    screen.getByRole("alert").id
  )
  expect(password()).toHaveFocus()
  expect(sent).toEqual([])
})

describe("a refused password is told under the field, and stays there", () => {
  test.each([
    ["password_too_short", "Use at least 8 characters."],
    ["password_too_long", "Use at most 128 characters."],
    ["password_too_common", COMMON],
    ["invalid_request", "Use at least 8 characters."],
  ] as const)("%s", async (code, text) => {
    const fields = code === "invalid_request" ? ["new_password"] : []
    answerReset(() => refuse(422, code, { fields }))
    await save(PASSWORD)

    const alert = await screen.findByRole("alert")
    expect(alert).toHaveTextContent(text)
    expect(password()).toBeInvalid()
    expect(password().getAttribute("aria-describedby")).toContain(alert.id)
    expect(password()).toHaveFocus()
    expect(password()).toHaveValue(PASSWORD)
    expect(sent).toEqual([{ token: TOKEN, new_password: PASSWORD }])
    expect(signOuts).toBe(0)
  })
})

test("after a refusal the same link works with a better password", async () => {
  answerReset(() => refuse(422, "password_too_common"))
  const user = await save("password1")
  await screen.findByRole("alert")

  answerReset(noContent)
  await user.clear(password())
  await user.type(password(), PASSWORD)
  await user.click(submitButton())

  await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"))
  expect(sent[1]).toEqual({ token: TOKEN, new_password: PASSWORD })
  // Until the sign-in page has loaded
  expect(submitButton()).toHaveAttribute("aria-disabled", "true")
})

describe("a dead link", () => {
  const expectDead = () => {
    expect(heading()).toHaveTextContent("This link no longer works")
    expect(heading()).toHaveAccessibleDescription(
      "This link has expired or has already been used."
    )
    expect(screen.queryByLabelText("New password")).toBeNull()
  }

  test("is found on submitting, and a new one can be requested", async () => {
    answerReset(() => refuse(410, "link_expired"))
    const user = await save(PASSWORD)

    await waitFor(expectDead)
    expect(heading()).toHaveFocus()
    expect(signOuts).toBe(0)

    await user.click(screen.getByRole("button", { name: "Request a new link" }))
    expect(heading()).toHaveTextContent("Reset password")
    expect(heading()).toHaveFocus()
    expect(screen.getByLabelText("Email address")).toBeVisible()
  })

  test.each([
    ["no token", undefined],
    ["an empty token", ""],
  ])("is shown at once for %s", (_case, token) => {
    renderWithApi(<ResetPassword token={token} />)
    expectDead()
    expect(
      screen.getByRole("button", { name: "Request a new link" })
    ).toBeVisible()
  })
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
      "a refusal that names no field of the form",
      () => refuse(422, "invalid_request", { fields: ["token"] }),
      "Something went wrong. Please try again later.",
    ],
  ])("%s", async (_case, answer, text) => {
    answerReset(answer)
    await save(PASSWORD)

    const alert = await screen.findByRole("alert")
    expect(alert.textContent).toBe(text)
    expect(alert.compareDocumentPosition(password())).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
    expect(password()).toHaveValue(PASSWORD)
    // Nothing is repeated by itself
    expect(sent).toHaveLength(1)
    expect(signOuts).toBe(0)
  })
})

test("a double press sends one request, and the person can send again after a failure", async () => {
  let failNow = () => {}
  const held = new Promise<void>((resolve) => {
    failNow = resolve
  })
  answerReset(async () => {
    await held
    return HttpResponse.error()
  })
  const user = userEvent.setup()
  renderWithApi(<ResetPassword token={TOKEN} />)
  await user.type(password(), PASSWORD)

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

describe("a finished reset is told at sign-in", () => {
  const DONE = "Password changed. Sign in with your new password."

  const anna = createTestPerson({ email_confirmed: true })

  const openSignIn = () =>
    renderWithApi(
      <GuestsOnly>
        <SignInForm />
      </GuestsOnly>
    )

  test("when this browser was signed out too", async () => {
    answerReset(noContent)
    await save(PASSWORD)
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"))
    expect(signOuts).toBe(1)
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(TOKEN)
    cleanup()

    server.use(
      http.get(apiUrl("/me"), () => refuse(401, "not_signed_in")),
      http.post(apiUrl("/auth/refresh"), () => refuse(401, "not_signed_in"))
    )
    openSignIn()
    expect(await screen.findByText(DONE)).toBeVisible()
  })

  // The old access token still works for up to 10 minutes, so /me knows the person
  test.each([
    ["no answer", () => HttpResponse.error()],
    ["a failure of the API", () => HttpResponse.json(null, { status: 500 })],
  ])("when signing out failed: %s", async (_case, answerSignOut) => {
    answerReset(noContent, answerSignOut)
    await save(PASSWORD)
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"))
    expect(signOuts).toBe(1)
    cleanup()
    vi.mocked(leaveTo).mockClear()

    server.use(http.get(apiUrl("/me"), () => HttpResponse.json(anna)))
    openSignIn()
    expect(await screen.findByText(DONE)).toBeVisible()
    expect(screen.getByLabelText("Password")).toBeVisible()
    expect(leaveTo).not.toHaveBeenCalled()
  })

  test("when signing out takes long", async () => {
    const { promise: held, resolve: release } = Promise.withResolvers<void>()
    answerReset(noContent, async () => {
      await held
      return noContent()
    })
    await save(PASSWORD)
    await waitFor(() => expect(signOuts).toBe(1))
    // Already now, should the person leave the page
    expect(sessionStorage.getItem("sign-in-record")).toContain("password_reset")
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"), {
      timeout: 4000,
    })
    // So that it does not keep the turn from the next test
    release()
    cleanup()
    vi.mocked(leaveTo).mockClear()

    server.use(http.get(apiUrl("/me"), () => HttpResponse.json(anna)))
    openSignIn()
    expect(await screen.findByText(DONE)).toBeVisible()
    expect(leaveTo).not.toHaveBeenCalled()
  })

  const MINUTE = 60 * 1000
  test.each([
    ["more than 10 minutes ago", 11 * MINUTE, false],
    ["and someone has signed in since in another tab", MINUTE, true],
  ])(
    "signing out failed %s: a signed-in person goes to the app",
    async (_case, age, hasSignedIn) => {
      saveSignInRecord({
        reason: "password_reset",
        oldSessionSince: Date.now() - age,
      })
      if (hasSignedIn) rememberSignIn()
      server.use(http.get(apiUrl("/me"), () => HttpResponse.json(anna)))
      openSignIn()
      await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/"))
      expect(screen.queryByLabelText("Password")).toBeNull()
    }
  )

  test("a person who has signed in since goes to the app", async () => {
    answerReset(noContent)
    await save(PASSWORD)
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/sign-in"))
    cleanup()

    server.use(http.get(apiUrl("/me"), () => HttpResponse.json(anna)))
    openSignIn()
    await waitFor(() => expect(leaveTo).toHaveBeenCalledWith("/"))
    expect(screen.queryByLabelText("Password")).toBeNull()
  })
})
