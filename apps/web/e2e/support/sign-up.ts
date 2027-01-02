import type { Page } from "@playwright/test"

export async function fillInSignUp(
  page: Page,
  person: { name: string; email: string; password: string }
) {
  await page.getByLabel("Full name").fill(person.name)
  await page.getByLabel("Email address").fill(person.email)
  await page.getByLabel("Password", { exact: true }).fill(person.password)
}

export const pressSignUp = (page: Page) =>
  page.getByRole("button", { name: "Sign up free" }).click()

// Signs up and waits for the home page
export async function signUp(
  page: Page,
  person: { name: string; email: string; password: string }
) {
  await page.goto("/sign-up")
  await fillInSignUp(page, person)
  await pressSignUp(page)
  await page.getByRole("heading", { name: person.name }).waitFor()
}
