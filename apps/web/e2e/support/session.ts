import { expect, type BrowserContext, type Page } from "@playwright/test"

import { API_URL } from "./settings"

const ME = `${API_URL}/api/v1/me`

// A page that has just opened may still be asking who is signed in. A check on the
// return to the tab would join that request and see the cookies as they were
async function clearCookies(context: BrowserContext, name?: string) {
  await Promise.all(
    context.pages().map((page) => page.waitForLoadState("networkidle"))
  )
  await context.clearCookies(name ? { name } : undefined)
}

// The browser drops the cookie when the access token expires, after 10 minutes
export const expireAccessToken = (context: BrowserContext) =>
  clearCookies(context, "access_token")

// Both cookies live as long as their tokens, so an ended session leaves none
export const endSession = (context: BrowserContext) => clearCookies(context)

// The person comes back from another tab, and the app checks who is signed in.
// Playwright keeps every page visible, so only the event is sent
export const returnToTab = (page: Page) =>
  page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange", { bubbles: true }))
  )

// The same, and waits until the API has answered with this status
export async function returnToTabAndCheck(page: Page, status: number) {
  const answer = page.waitForResponse(
    (response) => response.url() === ME && response.status() === status
  )
  await returnToTab(page)
  await (await answer).finished()
}

// Asks the API itself, with the cookies of this browser
export async function expectSignedOut(context: BrowserContext) {
  const answer = await context.request.get(ME)
  expect(answer.status()).toBe(401)
}
