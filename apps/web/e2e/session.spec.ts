import type { Page } from "@playwright/test"

import { getAlerts } from "./support/alerts"
import { holdRefresh } from "./support/held-refresh"
import { expectToFitPhone, PHONE } from "./support/phone"
import { watchFor } from "./support/seen"
import {
  endSession,
  expectSignedOut,
  expireAccessToken,
  returnToTab,
  returnToTabAndCheck,
} from "./support/session"
import { API_URL, WEB_URL } from "./support/settings"
import {
  askToSignOut,
  fillInSignIn,
  pressSignIn,
  signOut,
} from "./support/sign-in"
import { fillInSignUp, pressSignUp, signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

const ENDED = "Your session has ended. Please sign in again."

// Any address that only a signed-in person can open
const ANNAS_PAGE = "/?page=2#totals"

const heading = (page: Page, name: string) =>
  page.getByRole("heading", { name })

const notice = (page: Page) => page.getByRole("status").getByText(ENDED)

const readStorage = (page: Page) =>
  page.evaluate(() => JSON.stringify({ ...sessionStorage }))

const getRecord = (page: Page) =>
  page.evaluate(() => sessionStorage.getItem("sign-in-record"))

test("an expired access token is renewed without the person noticing", async ({
  page,
  context,
  newPerson,
}) => {
  const other = await watchFor(page, {
    css: "form, [role=status], [role=alert]",
  })
  await signUp(page, newPerson)
  await other.forget()

  await expireAccessToken(context)
  await returnToTabAndCheck(page, 200)

  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL("/")
  expect(await other.wasSeen()).toBe(false)

  // The page also opens anew with an expired token
  await expireAccessToken(context)
  await page.reload()
  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL("/")
})

test("when a session ends, sign-in says so, and the same person returns to their page", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto(ANNAS_PAGE)
  await expect(heading(page, newPerson.name)).toBeVisible()

  await endSession(context)
  await returnToTab(page)
  await expect(page).toHaveURL("/sign-in")
  await expect(notice(page)).toBeVisible()
  await expect(page.getByText(newPerson.name)).toHaveCount(0)

  // It stays through a reload and through a wrong password
  await page.reload()
  await expect(notice(page)).toBeVisible()
  await fillInSignIn(page, { ...newPerson, password: "wrong-river-41" })
  await pressSignIn(page)
  await expect(getAlerts(page)).toHaveText("Email or password is incorrect.")
  expect(await readStorage(page)).not.toContain("wrong-river-41")

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL(ANNAS_PAGE)
  expect(await getRecord(page)).toBeNull()
  expect(await readStorage(page)).not.toContain(newPerson.password)
})

test("nothing of the person is left while the sign-in page is loading", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await endSession(context)
  // After a 204 the browser stays on the page it is leaving
  await page.route(`${WEB_URL}/sign-in`, (route) =>
    route.fulfill({ status: 204 })
  )
  const leaving = page.waitForRequest(`${WEB_URL}/sign-in`)
  await returnToTab(page)
  await leaving

  await expect(page.getByText(newPerson.name)).toHaveCount(0)
  await expect(page.getByRole("button", { name: "Sign out" })).toHaveCount(0)
})

test("a session that ended while the page was closed is noticed when it opens", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto(ANNAS_PAGE)
  await expect(heading(page, newPerson.name)).toBeVisible()

  await endSession(context)
  await page.reload()

  await expect(page).toHaveURL("/sign-in")
  await expect(notice(page)).toBeVisible()
  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL(ANNAS_PAGE)
})

test("after someone else's session a different person starts at the home page", async ({
  page,
  context,
  newPerson,
}) => {
  const boris = {
    ...newPerson,
    name: "Boris Lane",
    email: `boris-${newPerson.email}`,
  }
  await signUp(page, boris)
  await signOut(page)
  await signUp(page, newPerson)
  await page.goto(ANNAS_PAGE)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await endSession(context)
  await returnToTab(page)
  await expect(notice(page)).toBeVisible()

  await fillInSignIn(page, boris)
  await pressSignIn(page)

  await expect(heading(page, boris.name)).toBeVisible()
  await expect(page).toHaveURL("/")
  expect(await getRecord(page)).toBeNull()
})

test("after someone else's session a new person who signs up starts at the home page", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto(ANNAS_PAGE)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await endSession(context)
  await returnToTab(page)
  await expect(notice(page)).toBeVisible()

  await page.getByRole("link", { name: "Sign up free" }).click()
  await expect(page).toHaveURL("/sign-up")
  const boris = {
    ...newPerson,
    name: "Boris Lane",
    email: `boris-${newPerson.email}`,
  }
  await fillInSignUp(page, boris)
  await pressSignUp(page)

  await expect(heading(page, boris.name)).toBeVisible()
  await expect(page).toHaveURL("/")
  expect(await getRecord(page)).toBeNull()
})

for (const address of [
  "https://example.com/",
  "//example.com/",
  "/\\example.com/",
  "/.//example.com/",
  "https://",
  "javascript:document.body.remove()",
]) {
  test(`a return address outside the app is ignored: ${address}`, async ({
    page,
    context,
    newPerson,
  }) => {
    await signUp(page, newPerson)
    await endSession(context)
    await returnToTab(page)
    await expect(notice(page)).toBeVisible()
    await page.evaluate((returnTo) => {
      const record = JSON.parse(sessionStorage.getItem("sign-in-record")!)
      if (!record.returnTo) throw new Error("No return address in the record")
      sessionStorage.setItem(
        "sign-in-record",
        JSON.stringify({ ...record, returnTo })
      )
    }, address)

    await fillInSignIn(page, newPerson)
    await pressSignIn(page)
    await page.waitForURL((url) => url.href !== `${WEB_URL}/sign-in`)
    await expect(page.getByRole("heading").first()).toBeVisible()
    expect(new URL(page.url()).origin).toBe(WEB_URL)
  })
}

test("a first-time guest and a person who signed out see an ordinary sign-in page", async ({
  page,
  newPerson,
}) => {
  const ended = await watchFor(page, { css: "form", text: ENDED })
  await page.goto("/")
  await expect(page).toHaveURL("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  expect(await ended.wasSeen()).toBe(false)

  await signUp(page, newPerson)
  await signOut(page)
  expect(await readStorage(page)).toBe("{}")
  // Not even when they open the app again
  await page.goto("/")
  await expect(page).toHaveURL("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  expect(await ended.wasSeen()).toBe(false)
})

test("the address of a page does not go to the server with the next request", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const toHome = page.waitForRequest(`${WEB_URL}/`)
  await page.goto("/sign-in?token=secret")
  const home = await toHome
  expect((await home.allHeaders()).referer ?? "").not.toContain("secret")
})

test("signing out in one tab closes the other, and signing in opens it", async ({
  page,
  context,
  newPerson,
}) => {
  const other = await context.newPage()
  await signUp(page, newPerson)
  await other.goto("/")
  await expect(heading(other, newPerson.name)).toBeVisible()

  await signOut(page)
  await expect(other).toHaveURL("/sign-in")
  await expect(other.locator("form")).toBeVisible()
  await expect(other.getByText(newPerson.name)).toHaveCount(0)
  // The person ended this session themselves
  await expect(notice(other)).toHaveCount(0)

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(heading(other, newPerson.name)).toBeVisible()
  await expect(other).toHaveURL("/")
})

test("after an ended session, signing in in one tab returns the other to its page", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const other = await context.newPage()
  await other.goto(ANNAS_PAGE)
  await expect(heading(other, newPerson.name)).toBeVisible()
  await endSession(context)
  for (const tab of [page, other]) {
    await returnToTab(tab)
    await expect(notice(tab)).toBeVisible()
  }

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)

  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL("/")
  await expect(heading(other, newPerson.name)).toBeVisible()
  await expect(other).toHaveURL(ANNAS_PAGE)
  expect(await getRecord(other)).toBeNull()
})

// An address of another site, so that the tab leaves the app
const ELSEWHERE = "about:blank"

test("a notice that was never answered is not shown after a later sign-out", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await endSession(context)
  await returnToTab(page)
  await expect(notice(page)).toBeVisible()
  await page.goto(ELSEWHERE)

  const other = await context.newPage()
  await other.goto("/sign-in")
  await fillInSignIn(other, newPerson)
  await pressSignIn(other)
  await expect(heading(other, newPerson.name)).toBeVisible()
  await page.goto("/")
  await expect(heading(page, newPerson.name)).toBeVisible()
  expect(await getRecord(page)).toBeNull()

  await signOut(other)
  await expect(page).toHaveURL("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  await expect(notice(page)).toHaveCount(0)
})

test("a sign-out while the other tab is on another site is not an ended session", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const other = await context.newPage()
  await other.goto("/")
  await expect(heading(other, newPerson.name)).toBeVisible()
  await page.goto(ELSEWHERE)
  await signOut(other)

  await page.goto("/")
  await expect(page).toHaveURL("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  await expect(notice(page)).toHaveCount(0)
  expect(await readStorage(page)).toBe("{}")
})

test("a notice of a session that ended before a sign-out is out of date", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await endSession(context)
  await returnToTab(page)
  await expect(notice(page)).toBeVisible()
  await page.goto(ELSEWHERE)

  const other = await context.newPage()
  await other.goto("/sign-in")
  await fillInSignIn(other, newPerson)
  await pressSignIn(other)
  await expect(heading(other, newPerson.name)).toBeVisible()
  await signOut(other)

  await page.goto("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  await expect(notice(page)).toHaveCount(0)
})

test("a failed read after signing in does not lose the way back", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.goto(ANNAS_PAGE)
  await expect(heading(page, newPerson.name)).toBeVisible()
  await endSession(context)
  await returnToTab(page)
  await expect(notice(page)).toBeVisible()

  await fillInSignIn(page, newPerson)
  // Once: the next attempt gets through
  await page.route(`${API_URL}/api/v1/me`, (route) => route.abort(), {
    times: 1,
  })
  await pressSignIn(page)

  await expect(heading(page, newPerson.name)).toBeVisible()
  await expect(page).toHaveURL(ANNAS_PAGE)
  expect(await getRecord(page)).toBeNull()
})

// Without the lock in session.ts these two fail: the late answer to the refresh
// brings back the cookies that the sign-out has just cleared
for (const where of ["the same tab", "another tab"]) {
  test(`signing out during a refresh in ${where} leaves the person signed out`, async ({
    page,
    context,
    newPerson,
  }) => {
    await signUp(page, newPerson)
    const refreshing = where === "the same tab" ? page : await context.newPage()
    if (refreshing !== page) await refreshing.goto("/")
    await expect(heading(refreshing, newPerson.name)).toBeVisible()

    const refresh = await holdRefresh(context)
    try {
      await expireAccessToken(context)
      await returnToTab(refreshing)
      await refresh.held

      const dialog = await askToSignOut(page)
      await dialog.getByRole("button", { name: "Sign out" }).click()
      await refresh.releaseIfNoSignOut()

      for (const tab of new Set([page, refreshing])) {
        await expect(heading(tab, "Sign in")).toBeVisible()
        await expect(tab.locator("form")).toBeVisible()
        await expect(notice(tab)).toHaveCount(0)
      }
      await expectSignedOut(context)
    } finally {
      refresh.close()
    }
  })
}

test("a guest who types an email, leaves the tab and returns still sees it", async ({
  page,
  newPerson,
}) => {
  await page.goto("/sign-in")
  await page.getByLabel("Email address").fill(newPerson.email)
  await returnToTabAndCheck(page, 401)
  await expect(page.getByLabel("Email address")).toHaveValue(newPerson.email)

  // Also when the server does not answer the check
  await page.route(`${API_URL}/**`, (route) => route.abort())
  const failed = page.waitForEvent("requestfailed")
  await returnToTab(page)
  await failed
  await expect(page.getByLabel("Email address")).toHaveValue(newPerson.email)
})

test.describe("on a phone 390 px wide", () => {
  test.use({ viewport: PHONE })

  test("the notice of an ended session fits without scrolling sideways", async ({
    page,
    context,
    newPerson,
  }) => {
    await signUp(page, newPerson)
    await endSession(context)
    await returnToTab(page)
    await expect(notice(page)).toBeVisible()
    await expectToFitPhone(page)
  })
})
