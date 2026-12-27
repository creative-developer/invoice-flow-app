import type { Page } from "@playwright/test"

import { getAlerts } from "./support/alerts"
import { getEmailedLink } from "./support/mailpit"
import { API_URL, WEB_URL } from "./support/settings"
import { fillInSignUp, pressSignUp, signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

test("a guest signs up and lands on the home page with their name", async ({
  page,
  newPerson,
}) => {
  await page.goto("/")
  await expect(page).toHaveURL("/sign-up")

  await fillInSignUp(page, newPerson)
  await pressSignUp(page)

  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()

  const link = await getEmailedLink(newPerson.email, "/confirm-email")
  expect(link.origin).toBe(WEB_URL)
})

test("the button stays disabled until the home page has loaded", async ({
  page,
  newPerson,
}) => {
  let sent = 0
  page.on("request", (request) => {
    const isSignUp = request.url().endsWith("/auth/sign-up")
    if (isSignUp && request.method() === "POST") sent += 1
  })
  await page.goto("/sign-up")
  await fillInSignUp(page, newPerson)
  // After a 204 the browser stays on the page it is leaving
  await page.route(`${WEB_URL}/`, (route) => route.fulfill({ status: 204 }))

  const leaving = page.waitForRequest(`${WEB_URL}/`)
  const button = page.getByRole("button", { name: "Sign up free" })
  await button.dblclick()
  await leaving

  await expect(button).toBeDisabled()
  await button.click({ force: true })
  await expect(button).toBeDisabled()
  expect(sent).toBe(1)
})

test("the API's refusals reach the form", async ({
  page,
  browser,
  newPerson,
}) => {
  await signUp(page, newPerson)

  const guest = await (await browser.newContext()).newPage()
  await guest.goto("/sign-up")
  await fillInSignUp(guest, { ...newPerson, password: "password1" })
  await pressSignUp(guest)
  await expect(getAlerts(guest)).toHaveText(
    "This password is too common. Choose a less predictable one."
  )

  await guest.getByLabel("Password", { exact: true }).fill(newPerson.password)
  await pressSignUp(guest)
  await expect(getAlerts(guest)).toHaveText(
    "This email already has an account. Sign in or reset your password."
  )
  await expect(guest.getByLabel("Email address")).toHaveValue(newPerson.email)
})

test("a signed-in person who opens sign-up goes home without seeing the form", async ({
  page,
  newPerson,
}) => {
  // Remembers whether a form was on a page at any moment, however short
  await page.addInitScript(() => {
    new MutationObserver(() => {
      if (document.querySelector("form")) sessionStorage.setItem("form", "seen")
    }).observe(document, { childList: true, subtree: true })
  })
  const wasFormSeen = () =>
    page.evaluate(() => sessionStorage.getItem("form") === "seen")

  await signUp(page, newPerson)
  expect(await wasFormSeen()).toBe(true)
  await page.evaluate(() => sessionStorage.clear())

  await page.goto("/sign-up")
  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
  expect(await wasFormSeen()).toBe(false)
})

test("without an answer from the server the person stays and tries again", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)

  await page.route(`${API_URL}/**`, (route) => route.abort())
  await page.reload()
  await expect(getAlerts(page)).toHaveText(
    "Could not reach the server. Please try again."
  )
  await expect(page).toHaveURL("/")

  await page.unroute(`${API_URL}/**`)
  await page.getByRole("button", { name: "Try again" }).click()
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
})

test("on a computer the form stands beside the dark panel", async ({
  page,
}) => {
  await page.goto("/sign-up")
  const form = await page.locator("form").boundingBox()
  const panel = await page.getByRole("complementary").boundingBox()
  expect(form!.x + form!.width).toBeLessThanOrEqual(panel!.x)
})

test.describe("on a phone 390 px wide", () => {
  test.use({ viewport: { width: 390, height: 844 } })

  const expectToFit = async (page: Page) =>
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth)
    ).toBeLessThanOrEqual(390)

  test("the screens fit without scrolling sideways", async ({
    page,
    newPerson,
  }) => {
    await page.goto("/sign-up")
    await expect(page.getByRole("img", { name: "InvoiceFlow" })).toBeVisible()
    await expect(page.locator("form")).toBeVisible()
    await expect(page.getByRole("complementary")).toBeHidden()
    await expectToFit(page)

    await pressSignUp(page)
    await expect(getAlerts(page)).toHaveCount(3)
    await expectToFit(page)

    await fillInSignUp(page, { ...newPerson, email: "anna@mailinator.com" })
    await pressSignUp(page)
    await expect(getAlerts(page)).toContainText("support@invoiceflow.example")
    await expectToFit(page)

    // The longest name the API takes, in one word
    await signUp(page, { ...newPerson, name: "A".repeat(255) })
    await expectToFit(page)

    await page.route(`${API_URL}/**`, (route) => route.abort())
    await page.reload()
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible()
    await expectToFit(page)
  })
})
