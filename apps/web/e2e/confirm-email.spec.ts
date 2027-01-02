import type { BrowserContext, Page } from "@playwright/test"

import { getAlerts } from "./support/alerts"
import { getEmailedLink } from "./support/mailpit"
import { expectToFitPhone, PHONE } from "./support/phone"
import { endSession, returnToTab } from "./support/session"
import { API_URL } from "./support/settings"
import { fillInSignIn, pressSignIn, signOut } from "./support/sign-in"
import { signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

const SIGN_IN_TO_CONFIRM = "Sign in to confirm your email."

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true })

const getLink = async (person: { email: string }) =>
  (await getEmailedLink(person.email, "/confirm-email")).href

// Asks the API itself, with the cookies of this browser
async function hasConfirmedEmail(context: BrowserContext) {
  const answer = await context.request.get(`${API_URL}/api/v1/me`)
  expect(answer.ok()).toBe(true)
  return (await answer.json()).email_confirmed as boolean
}

// Everything that could give the token away: addresses, referrers and the console
function watchForToken(page: Page, link: string) {
  const token = new URL(link).searchParams.get("token")!
  const leaks: string[] = []
  const referrers: Promise<void>[] = []
  page.on("console", (message) => {
    if (message.text().includes(token)) leaks.push(message.text())
  })
  page.on("request", (request) => {
    const isLinkItself = new URL(request.url()).pathname === "/confirm-email"
    if (!isLinkItself && request.url().includes(token)) {
      leaks.push(request.url())
    }
    referrers.push(
      request.allHeaders().then(({ referer = "" }) => {
        if (referer.includes(token)) leaks.push(`referrer ${referer}`)
      })
    )
  })
  return async () => {
    await Promise.all(referrers)
    return leaks
  }
}

test("a signed-in person opens the link, and it says that it was used when opened again", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const link = await getLink(newPerson)
  let sent = 0
  page.on("request", (request) => {
    const isConfirmation = request.url().endsWith("/auth/confirm-email")
    if (isConfirmation && request.method() === "POST") sent += 1
  })
  let letGo = () => {}
  const held = new Promise<void>((resolve) => {
    letGo = resolve
  })
  await page.route(`${API_URL}/**/confirm-email`, async (route) => {
    await held
    await route.continue()
  })

  await page.goto(link)
  await expect(heading(page, "Confirming your email")).toBeVisible()
  letGo()
  await expect(heading(page, "Email confirmed")).toBeVisible()
  expect(sent).toBe(1)
  expect(await hasConfirmedEmail(context)).toBe(true)

  await page.getByRole("link", { name: "Go to InvoiceFlow" }).click()
  await expect(page).toHaveURL("/")
  await expect(heading(page, newPerson.name)).toBeVisible()

  await page.goto(link)
  await expect(heading(page, "Your email is already confirmed")).toBeVisible()
})

test("a guest signs in, and the same link confirms the email", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)
  const link = await getLink(newPerson)
  const getLeaks = watchForToken(page, link)

  await page.goto(link)
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(SIGN_IN_TO_CONFIRM)

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(heading(page, "Email confirmed")).toBeVisible()
  await expect(page).toHaveURL(link)
  expect(await hasConfirmedEmail(context)).toBe(true)
  expect(
    await page.evaluate(() => sessionStorage.getItem("sign-in-record"))
  ).toBeNull()
  expect(await getLeaks()).toEqual([])
})

// In the tab of a link that has already said what came of it
for (const how of ["returns to the tab", "loads the page again"]) {
  test(`after "Email confirmed" an ended session is told as such: the person ${how}`, async ({
    page,
    context,
    newPerson,
  }) => {
    const boris = {
      ...newPerson,
      name: "Boris Lane",
      // Without her address in his, which would find his messages as well
      email: newPerson.email.replace("anna", "boris"),
    }
    await signUp(page, boris)
    await signOut(page)
    await signUp(page, newPerson)
    await page.goto(await getLink(newPerson))
    await expect(heading(page, "Email confirmed")).toBeVisible()

    await endSession(context)
    if (how === "returns to the tab") await returnToTab(page)
    else await page.reload()
    await expect(page).toHaveURL("/sign-in")
    await expect(page.getByRole("status")).toHaveText(
      "Your session has ended. Please sign in again."
    )

    // Anna's link is nothing to Boris
    await fillInSignIn(page, boris)
    await pressSignIn(page)
    await expect(heading(page, boris.name)).toBeVisible()
    await expect(page).toHaveURL("/")
  })
}

test('after "Email confirmed" a sign-out in another tab leads to an ordinary sign-in page', async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto(await getLink(newPerson))
  await expect(heading(page, "Email confirmed")).toBeVisible()

  const other = await context.newPage()
  await other.goto("/")
  await signOut(other)

  await expect(page).toHaveURL("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  await expect(page.getByRole("status")).toHaveCount(0)
  // The token is not kept either
  expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage }))).toBe(
    "{}"
  )
})

test("a link for another account confirms nothing and still works for its holder", async ({
  page,
  context,
  browser,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const link = await getLink(newPerson)

  const boris = {
    ...newPerson,
    name: "Boris Lane",
    email: `boris-${newPerson.email}`,
  }
  const other = await browser.newContext()
  const borisPage = await other.newPage()
  await signUp(borisPage, boris)
  await borisPage.goto(link)
  await expect(
    heading(borisPage, "This link is for a different account")
  ).toBeVisible()
  expect(await hasConfirmedEmail(other)).toBe(false)
  expect(await hasConfirmedEmail(context)).toBe(false)

  await page.goto(link)
  await expect(heading(page, "Email confirmed")).toBeVisible()
  expect(await hasConfirmedEmail(context)).toBe(true)
  await other.close()
})

test("after a link for another account its holder signs in, and it confirms the email", async ({
  page,
  context,
  newPerson,
}) => {
  const boris = {
    ...newPerson,
    name: "Boris Lane",
    email: newPerson.email.replace("anna", "boris"),
  }
  await signUp(page, newPerson)
  const link = await getLink(newPerson)
  await signOut(page)
  await signUp(page, boris)
  await page.goto(link)
  await expect(
    heading(page, "This link is for a different account")
  ).toBeVisible()

  const other = await context.newPage()
  await other.goto("/")
  await signOut(other)
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(SIGN_IN_TO_CONFIRM)

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(heading(page, "Email confirmed")).toBeVisible()
  expect(await hasConfirmedEmail(context)).toBe(true)
})

test("a stranger who signs up with Anna's email does not get it confirmed when Anna opens the link", async ({
  page,
  browser,
  newPerson,
}) => {
  const strangers = await browser.newContext()
  await signUp(await strangers.newPage(), { ...newPerson, name: "A Stranger" })
  const link = await getLink(newPerson)

  await page.goto(link)
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("status")).toHaveText(SIGN_IN_TO_CONFIRM)
  await expect(page.locator("form")).toBeVisible()

  expect(await hasConfirmedEmail(strangers)).toBe(false)
  await strangers.close()
})

test("a new link asked for right after the sign-up: when to try again", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto("/confirm-email")
  await expect(heading(page, "This link no longer works")).toBeVisible()

  // The message sent at sign-up counts
  await page.getByRole("button", { name: "Send a new link" }).click()
  await expect(getAlerts(page)).toHaveText(
    "Too many attempts. Try again in 1 minute."
  )
})

test.describe("on a phone 390 px wide", () => {
  test.use({ viewport: PHONE })

  test("every state fits without scrolling sideways", async ({
    page,
    newPerson,
  }) => {
    // The longest part before the "@" that an address can have, in one word
    const person = {
      ...newPerson,
      email: `${newPerson.email.split("@")[0].padEnd(64, "a")}@example.com`,
    }
    await signUp(page, person)
    const link = await getLink(person)

    await page.route(`${API_URL}/**/confirm-email`, (route) => route.abort())
    await page.goto(link)
    await expect(getAlerts(page)).toHaveText(
      "Could not reach the server. Please try again."
    )
    await expectToFitPhone(page)
    await page.unroute(`${API_URL}/**/confirm-email`)

    await page.goto("/confirm-email?token=never-valid")
    await expect(heading(page, "This link no longer works")).toBeVisible()
    await page.getByRole("button", { name: "Send a new link" }).click()
    await expect(getAlerts(page)).toBeVisible()
    await expectToFitPhone(page)

    // Not sent for real: the API takes one message a minute
    await page.route(`${API_URL}/**/confirmation-message`, (route) =>
      route.fulfill({
        status: 204,
        headers: {
          "access-control-allow-origin": new URL(page.url()).origin,
          "access-control-allow-credentials": "true",
        },
      })
    )
    await page.getByRole("button", { name: "Send a new link" }).click()
    await expect(heading(page, "Check your email")).toBeVisible()
    await expect(page.getByText(person.email)).toBeVisible()
    await expectToFitPhone(page)

    await page.goto(link)
    await expect(heading(page, "Email confirmed")).toBeVisible()
    await expectToFitPhone(page)
  })
})
