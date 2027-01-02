import type { Page } from "@playwright/test"

import { getEmailedLink } from "./support/mailpit"
import { expectToFitPhone, PHONE } from "./support/phone"
import { returnToTab } from "./support/session"
import { API_URL } from "./support/settings"
import { askToSignOut } from "./support/sign-in"
import { signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

const TOO_SOON = "Too many attempts. Try again in 1 minute."

const getToast = (page: Page) =>
  page.getByRole("region", { name: "Confirm your email" })

test("reminds after the sign-up until the email is confirmed by the link", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await expect(getToast(page)).toContainText(
    `We sent a link to ${newPerson.email}.`
  )

  const link = await getEmailedLink(newPerson.email, "/confirm-email")
  const other = await context.newPage()
  await other.goto(link.href)
  await expect(
    other.getByRole("heading", { name: "Email confirmed" })
  ).toBeVisible()
  await other.getByRole("link", { name: "Go to InvoiceFlow" }).click()
  await expect(
    other.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
  await expect(getToast(other)).toHaveCount(0)

  // The first tab learns of it when the person is back
  await expect(getToast(page)).toBeVisible()
  await returnToTab(page)
  await expect(getToast(page)).toHaveCount(0)
  await expect(
    page.getByRole("heading", { name: newPerson.name })
  ).toBeVisible()
})

test("the confirmation page does not remind", async ({ page, newPerson }) => {
  await signUp(page, newPerson)
  await expect(getToast(page)).toBeVisible()

  await page.goto("/confirm-email")
  await expect(
    page.getByRole("heading", { name: "This link no longer works" })
  ).toBeVisible()
  await expect(getToast(page)).toHaveCount(0)
})

test("asked right after the sign-up, says when to try again; closed, is back on the next page load", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  const toast = getToast(page)

  // The message sent at sign-up counts
  await toast.getByRole("button", { name: "Send again" }).click()
  await expect(toast.getByRole("alert")).toHaveText(TOO_SOON)

  await toast.getByRole("button", { name: "Close" }).click()
  await expect(toast).toHaveCount(0)
  await page.reload()
  await expect(toast).toBeVisible()
  await expect(toast.getByRole("alert")).toHaveCount(0)
})

test.describe("on a phone 390 px wide", () => {
  test.use({ viewport: PHONE })

  test("fits, and leaves the controls of the page free", async ({
    page,
    newPerson,
  }) => {
    // The longest part before the "@" that an address can have, in one word
    const person = {
      ...newPerson,
      email: `${newPerson.email.split("@")[0].padEnd(64, "a")}@example.com`,
    }
    await signUp(page, person)
    const toast = getToast(page)

    await page.route(`${API_URL}/**/confirmation-message`, (route) =>
      route.abort()
    )
    await toast.getByRole("button", { name: "Send again" }).click()
    await expect(toast.getByRole("alert")).toBeVisible()
    await expect(toast).toBeInViewport({ ratio: 1 })
    await expectToFitPhone(page)

    // A low window, such as a phone on its side: scrolled to the end, the page
    // shows its last control above the toast
    await page.setViewportSize({ width: PHONE.width, height: 360 })
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    const button = page.getByRole("button", { name: "Sign out" })
    const { y, height } = (await button.boundingBox())!
    expect(y).toBeGreaterThanOrEqual(0)
    expect(y + height).toBeLessThanOrEqual((await toast.boundingBox())!.y)
    await expectToFitPhone(page)
    await expect(await askToSignOut(page)).toBeVisible()
  })
})

test("the toast does not cover a button that the keyboard has reached", async ({
  page,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await expect(getToast(page)).toBeVisible()
  const button = page.getByRole("button", { name: "Sign out" })
  for (const size of [
    { width: 390, height: 400 },
    { width: 320, height: 300 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(size)
    await page.reload()
    await expect(getToast(page)).toBeVisible()
    await page.keyboard.press("Tab")
    await expect(button).toBeFocused()

    const box = (await button.boundingBox())!
    const toast = (await getToast(page).boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    // With room for the outline
    expect(box.y + box.height + 2).toBeLessThanOrEqual(toast.y)
  }
})
