import type { Page } from "@playwright/test"

import { getEmailedLink } from "./mailpit"

export const DONE = "Password changed. Sign in with your new password."
export const DEAD = "This link has expired or has already been used."

// From the open request page. Waits for the answer
export async function askForLink(page: Page, email: string) {
  await page.getByLabel("Email address").fill(email)
  await page.getByRole("button", { name: "Send reset link" }).click()
  await page.getByRole("heading", { name: "Check your email" }).waitFor()
}

// Asks as a guest, so that `page` keeps its own cookies, and returns the link
export async function getResetLink(page: Page, email: string) {
  const context = await page.context().browser()!.newContext()
  const guest = await context.newPage()
  await guest.goto("/request-password-reset")
  await askForLink(guest, email)
  await context.close()
  return (await getEmailedLink(email, "/reset-password")).href
}

export async function saveNewPassword(page: Page, password: string) {
  await page.getByLabel("New password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Save password" }).click()
}
