import { getAlerts } from "./support/alerts"
import { expectToFitPhone, PHONE } from "./support/phone"
import { watchFor } from "./support/seen"
import { API_URL, WEB_URL } from "./support/settings"
import {
  askToSignOut,
  fillInSignIn,
  pressSignIn,
  signOut,
} from "./support/sign-in"
import { fillInSignUp, pressSignUp, signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

test("a person signs up, signs out and signs in again", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)
  await expect(page).toHaveURL("/sign-in")

  // A wrong password and a wrong email are told in the same words
  const refusal = "Email or password is incorrect."
  await fillInSignIn(page, { ...newPerson, password: "wrong-river-41" })
  await pressSignIn(page)
  await expect(getAlerts(page)).toHaveText(refusal)
  await fillInSignIn(page, { ...newPerson, email: `no-${newPerson.email}` })
  await expect(getAlerts(page)).toHaveCount(0)
  await pressSignIn(page)
  await expect(getAlerts(page)).toHaveText(refusal)

  await fillInSignIn(page, newPerson)
  await pressSignIn(page)
  await expect(page).toHaveURL("/")
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
})

test("a taken email goes along to sign-in, but not in the address", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await signOut(page)
  await page.getByRole("link", { name: "Sign up free" }).click()
  await expect(page).toHaveURL("/sign-up")
  await fillInSignUp(page, newPerson)
  await pressSignUp(page)

  await getAlerts(page).getByRole("link", { name: "Sign in" }).click()
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByLabel("Email address")).toHaveValue(newPerson.email)

  await page.getByLabel("Password", { exact: true }).fill(newPerson.password)
  await pressSignIn(page)
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
})

for (const address of ["/sign-in", "/sign-up"]) {
  test(`a signed-in person who opens ${address} goes home without seeing the form`, async ({
    page,
    newPerson,
  }) => {
    const form = await watchFor(page, { css: "form" })
    await signUp(page, newPerson)
    expect(await form.wasSeen()).toBe(true)
    await form.forget()

    await page.goto(address)
    await expect(page).toHaveURL("/")
    await expect(
      page.getByRole("heading", { name: newPerson.name })
    ).toBeVisible()
    expect(await form.wasSeen()).toBe(false)
  })
}

test("after a sign-out the Back button shows nothing of the person", async ({
  page,
  newPerson,
}) => {
  const name = await watchFor(page, { css: "h1", text: newPerson.name })
  await signUp(page, newPerson)
  // Leaves two home pages in the history, so that Back leads to one of them
  await page.goto("/sign-up")
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
  await signOut(page)
  expect(await name.wasSeen()).toBe(true)
  await name.forget()

  const home = page.waitForRequest(`${WEB_URL}/`)
  await page.goBack()
  await home
  await expect(page).toHaveURL("/sign-in")
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible()
  expect(await name.wasSeen()).toBe(false)
})

test("a failed sign-out keeps the person on the page, and the second attempt works", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.route(`${API_URL}/**/sign-out`, (route) => route.abort())

  const dialog = await askToSignOut(page)
  const confirm = dialog.getByRole("button", { name: "Sign out" })
  await confirm.click()
  await expect(getAlerts(page)).toHaveText(
    "Could not sign you out. Please try again."
  )
  await expect(page).toHaveURL("/")

  await page.unroute(`${API_URL}/**/sign-out`)
  await confirm.click()
  await expect(page).toHaveURL("/sign-in")
  await page.goto("/")
  await expect(page).toHaveURL("/sign-in")
})

test("the buttons stay disabled until the next page has loaded", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  // After a 204 the browser stays on the page it is leaving
  await page.route(`${WEB_URL}/sign-in`, (route) =>
    route.fulfill({ status: 204 })
  )
  const toSignIn = page.waitForRequest(`${WEB_URL}/sign-in`)
  const dialog = await askToSignOut(page)
  await dialog.getByRole("button", { name: "Sign out" }).click()
  await toSignIn
  await expect(dialog.getByRole("button", { name: "Sign out" })).toBeDisabled()
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled()

  await page.unroute(`${WEB_URL}/sign-in`)
  await page.goto("/sign-in")
  await fillInSignIn(page, newPerson)
  await page.route(`${WEB_URL}/`, (route) => route.fulfill({ status: 204 }))
  const toHome = page.waitForRequest(`${WEB_URL}/`)
  await pressSignIn(page)
  await toHome
  await expect(page.getByRole("button", { name: "Sign in" })).toBeDisabled()
})

test.describe("on a phone 390 px wide", () => {
  test.use({ viewport: PHONE })

  test("sign-in and the sign-out dialog fit without scrolling sideways", async ({
    page,
    newPerson,
  }) => {
    await page.goto("/sign-in")
    await expect(page.locator("form")).toBeVisible()
    await expectToFitPhone(page)
    await pressSignIn(page)
    await expect(getAlerts(page)).toHaveCount(2)
    await expectToFitPhone(page)

    await signUp(page, newPerson)
    await page.route(`${API_URL}/**/sign-out`, (route) => route.abort())
    const dialog = await askToSignOut(page)
    await dialog.getByRole("button", { name: "Sign out" }).click()
    await expect(getAlerts(page)).toBeVisible()
    await expectToFitPhone(page)
    const box = await dialog.boundingBox()
    expect(box!.x).toBeGreaterThanOrEqual(0)
    expect(box!.x + box!.width).toBeLessThanOrEqual(PHONE.width)
  })
})
