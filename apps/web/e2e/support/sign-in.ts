import type { Page } from "@playwright/test"

type Credentials = { email: string; password: string }

export async function fillInSignIn(page: Page, person: Credentials) {
  await page.getByLabel("Email address").fill(person.email)
  await page.getByLabel("Password", { exact: true }).fill(person.password)
}

export const pressSignIn = (page: Page) =>
  page.getByRole("button", { name: "Sign in" }).click()

// Opens the dialog on the home page and returns it
export async function askToSignOut(page: Page) {
  await page.getByRole("button", { name: "Sign out" }).click()
  return page.getByRole("alertdialog", { name: "Sign out?" })
}

// Signs out from the home page and waits for the sign-in page
export async function signOut(page: Page) {
  const dialog = await askToSignOut(page)
  await dialog.getByRole("button", { name: "Sign out" }).click()
  await page.getByRole("heading", { name: "Sign in" }).waitFor()
}
