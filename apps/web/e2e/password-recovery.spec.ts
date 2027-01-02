import type { Page, Request } from "@playwright/test"

import { getAlerts } from "./support/alerts"
import { getEmailedLink } from "./support/mailpit"
import {
  askForLink,
  DEAD,
  DONE,
  getResetLink,
  saveNewPassword,
} from "./support/password-reset"
import { expectToFitPhone, PHONE } from "./support/phone"
import { expectSignedOut } from "./support/session"
import { API_URL, WEB_URL } from "./support/settings"
import { fillInSignIn, pressSignIn, signOut } from "./support/sign-in"
import { fillInSignUp, pressSignUp, signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

const NEW_PASSWORD = "loud-forest-52"

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name })

test("a person who forgot the password sets a new one from the message", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)

  // Everything that leaves the browser or is written to the console
  const addresses: string[] = []
  const requests: Request[] = []
  const logged: string[] = []
  page.on("request", (request) => {
    addresses.push(request.url())
    requests.push(request)
  })
  page.on("console", (message) => logged.push(message.text()))

  await page.getByLabel("Email address").fill(newPerson.email)
  await page.getByRole("link", { name: "Forgot password?" }).click()
  await expect(page).toHaveURL("/request-password-reset")
  await expect(page.getByLabel("Email address")).toHaveValue(newPerson.email)
  await askForLink(page, newPerson.email)
  await expect(page.getByRole("main")).toContainText(
    `If ${newPerson.email} has an account, we sent a link. It works for 1 hour.`
  )
  await expect(page).toHaveURL("/request-password-reset")

  const link = await getEmailedLink(newPerson.email, "/reset-password")
  expect(link.origin).toBe(WEB_URL)
  const token = link.searchParams.get("token")!
  await page.goto(link.href)
  await expect(
    page.getByText("You will be signed out on all devices.")
  ).toBeVisible()

  // A refused password does not use up the link
  await saveNewPassword(page, "password1")
  await expect(getAlerts(page)).toHaveText(
    "This password is too common. Choose a less predictable one."
  )
  await saveNewPassword(page, NEW_PASSWORD)
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(DONE)

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(getAlerts(page)).toHaveText("Email or password is incorrect.")
  await fillInSignIn(page, { ...newPerson, password: NEW_PASSWORD })
  await pressSignIn(page)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL("/")

  expect(addresses.filter((url) => url.includes(token))).toEqual([link.href])
  // The headers as sent: `headers()` has the referrer before the policy is applied
  const headers = await Promise.all(
    requests.map((request) => request.allHeaders())
  )
  const referrers = headers.map(({ referer }) => referer ?? "")
  expect(referrers).toContain(`${WEB_URL}/`)
  expect(referrers.filter((url) => url.includes(token))).toEqual([])
  expect(logged.filter((text) => text.includes(token))).toEqual([])
  const email = new RegExp(
    `${newPerson.email}|${encodeURIComponent(newPerson.email)}`
  )
  expect(addresses.filter((url) => email.test(url))).toEqual([])
})

test("a used link is dead, and a new one can be requested, also when signed in", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)
  const link = await getResetLink(page, newPerson.email)
  await page.goto(link)
  await saveNewPassword(page, NEW_PASSWORD)
  await expect(page.getByRole("status")).toHaveText(DONE)

  for (const who of ["guest", "signed in"]) {
    if (who === "signed in") {
      await page.goto("/sign-in")
      await fillInSignIn(page, { ...newPerson, password: NEW_PASSWORD })
      await pressSignIn(page)
      await expect(heading(page, newPerson.name)).toBeVisible()
    }
    await page.goto(link)
    // Only the API can judge the link
    await saveNewPassword(page, "third-meadow-63")
    await expect(heading(page, "This link no longer works")).toBeFocused()
    await expect(page.getByText(DEAD)).toBeVisible()

    await page.getByRole("button", { name: "Request a new link" }).click()
    await askForLink(page, newPerson.email)
  }
  // The dead link has ended no session
  await page.goto("/")
  await expect(heading(page, newPerson.name)).toBeVisible()
})

test.describe("before the scripts have loaded", () => {
  const link = "/reset-password?token=from-the-link"

  // The page as the server sends it, for as long as the test needs
  test.beforeEach(async ({ page }) => {
    await page.route(/\/_next\/.*\.js/, (route) => route.abort())
    await page.goto(link)
    await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD)
  })

  test("the new password cannot be sent", async ({ page }) => {
    const sent: string[] = []
    page.on("request", (request) => sent.push(request.url()))
    await page.getByLabel("New password", { exact: true }).press("Enter")
    await page
      .getByRole("button", { name: "Save password" })
      .click({ force: true })
    // The scripts are late, so the button says that it cannot be pressed
    await expect(page.getByRole("button", { name: "Save password" })).toHaveCSS(
      "background-color",
      "rgb(232, 237, 235)"
    )

    expect(sent).toEqual([])
    await expect(page).toHaveURL(link)
    await expect(page.getByLabel("New password", { exact: true })).toHaveValue(
      NEW_PASSWORD
    )
  })

  test("a form sent all the same keeps the password out of the address", async ({
    page,
  }) => {
    const sent = page.waitForRequest((request) => request.isNavigationRequest())
    await page
      .locator("form")
      .evaluate((form) => (form as HTMLFormElement).submit())

    expect((await sent).url()).not.toContain(NEW_PASSWORD)
    await expect(page).toHaveURL(link)
  })
})

test("a page that loads normally never shows its button as disabled", async ({
  page,
}) => {
  // The colour in every frame from the first one with the button
  await page.addInitScript(() => {
    const colors = new Set<string>()
    Object.assign(window, { colors })
    const look = () => {
      const button = document.querySelector("button[type=submit]")
      if (button) colors.add(getComputedStyle(button).backgroundColor)
      requestAnimationFrame(look)
    }
    look()
  })
  await page.goto("/reset-password?token=from-the-link")
  await expect(
    page.getByRole("button", { name: "Save password" })
  ).toBeEnabled()
  await page.waitForTimeout(300)

  expect(
    await page.evaluate(() => [
      ...(window as unknown as { colors: Set<string> }).colors,
    ])
  ).toEqual(["rgb(7, 91, 72)"])
})

test("an address without a token is a dead link at once", async ({ page }) => {
  for (const address of [
    "/reset-password",
    "/reset-password?token=",
    "/reset-password?token=a&token=b",
  ]) {
    await page.goto(address)
    await expect(heading(page, "This link no longer works")).toBeVisible()
    await expect(page.getByText(DEAD)).toBeVisible()
    await expect(page.locator("form")).toHaveCount(0)
  }
})

test("the answer is the same for an unknown email, and try again keeps it", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)

  const answers: string[] = []
  const unknown = `no-${newPerson.email}`
  for (const email of [newPerson.email, unknown]) {
    await page.goto("/request-password-reset")
    await askForLink(page, email)
    const text = await page.getByRole("main").innerText()
    expect(text).toContain(email)
    answers.push(text.replace(email, "the email"))
  }
  expect(answers[1]).toBe(answers[0])

  await page.getByRole("button", { name: "try again" }).click()
  await expect(page.getByLabel("Email address")).toHaveValue(unknown)
  await page.getByRole("link", { name: "Back to sign in" }).click()
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByLabel("Email address")).toHaveValue(unknown)
})

test("a taken email goes along to the reset request, but not in the address", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)
  await page.goto("/sign-up")
  await fillInSignUp(page, newPerson)
  await pressSignUp(page)

  await getAlerts(page)
    .getByRole("link", { name: "reset your password" })
    .click()
  await expect(page).toHaveURL("/request-password-reset")
  await expect(page.getByLabel("Email address")).toHaveValue(newPerson.email)
})

test("a reset while signed in signs out this tab and the other one", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const other = await context.newPage()
  await other.goto("/")
  await expect(heading(other, newPerson.name)).toBeVisible()

  await page.goto(await getResetLink(page, newPerson.email))
  await saveNewPassword(page, NEW_PASSWORD)

  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(DONE)
  await expect(other).toHaveURL("/sign-in")
  await expect(other.locator("form")).toBeVisible()
  await expect(other.getByText(newPerson.name)).toHaveCount(0)
  await expectSignedOut(context)
})

test("a reset is reported as done even if signing out afterwards fails", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const link = await getResetLink(page, newPerson.email)
  await page.route(`${API_URL}/**/sign-out`, (route) => route.abort())
  await page.goto(link)
  await saveNewPassword(page, NEW_PASSWORD)

  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(DONE)
  await page.reload()
  await expect(page.getByRole("status")).toHaveText(DONE)
  // The old access token is still here, and /me accepts it
  expect((await context.request.get(`${API_URL}/api/v1/me`)).status()).toBe(200)

  // Someone signs in in another tab: this one follows them into the app
  const other = await context.newPage()
  await other.goto("/reset-password")
  const session = await context.request.post(`${API_URL}/api/v1/auth/sign-in`, {
    headers: { Origin: WEB_URL },
    data: {
      email: newPerson.email,
      password: NEW_PASSWORD,
      remember_me: false,
    },
  })
  expect(session.status()).toBe(204)
  await other.evaluate(() => new BroadcastChannel("session").postMessage(null))
  await expect(page).toHaveURL("/")
  await expect(heading(page, newPerson.name)).toBeVisible()
})

test("a reset is reported soon even if signing out afterwards takes long", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const link = await getResetLink(page, newPerson.email)
  // Never answered
  await page.route(`${API_URL}/**/sign-out`, () => {})
  await page.goto(link)
  const back = page.getByRole("link", { name: "Back to sign in" })
  await expect(back).toBeVisible()
  const sent = page.waitForRequest(`${API_URL}/**/sign-out`)
  await saveNewPassword(page, NEW_PASSWORD)
  await sent
  await expect(back).toBeHidden()

  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(DONE)
})

test("after a failed sign-out the person signs in with the new password", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const link = await getResetLink(page, newPerson.email)
  await page.route(`${API_URL}/**/sign-out`, (route) => route.abort())
  await page.goto(link)
  await saveNewPassword(page, NEW_PASSWORD)
  await expect(page.getByRole("status")).toHaveText(DONE)

  await fillInSignIn(page, { ...newPerson, password: NEW_PASSWORD })
  await pressSignIn(page)
  await expect(page).toHaveURL("/")
  await expect(heading(page, newPerson.name)).toBeVisible()
  // The record is gone: the sign-in page is closed to them again
  await page.goto("/sign-in")
  await expect(page).toHaveURL("/")
})

test("a signed-in person who opens the request page goes home", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto("/request-password-reset")
  await expect(page).toHaveURL("/")
  await expect(heading(page, newPerson.name)).toBeVisible()
})

test.describe("on a phone 390 px wide", () => {
  test.use({ viewport: PHONE })

  test("the recovery screens fit without scrolling sideways", async ({
    page,
  }) => {
    await page.goto("/request-password-reset")
    await expect(page.locator("form")).toBeVisible()
    await expectToFitPhone(page)
    await page.getByRole("button", { name: "Send reset link" }).click()
    await expect(getAlerts(page)).toHaveCount(1)
    await expectToFitPhone(page)
    // An address in one long word
    await askForLink(page, `${"a".repeat(64)}@${"b".repeat(60)}.example.com`)
    await expectToFitPhone(page)

    await page.goto("/reset-password?token=dead")
    await expect(page.locator("form")).toBeVisible()
    await expectToFitPhone(page)
    await saveNewPassword(page, "password1")
    await expect(getAlerts(page)).toHaveCount(1)
    await expectToFitPhone(page)
    await saveNewPassword(page, NEW_PASSWORD)
    await expect(heading(page, "This link no longer works")).toBeVisible()
    await expectToFitPhone(page)
  })
})
