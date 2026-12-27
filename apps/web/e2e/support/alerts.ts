import type { Page } from "@playwright/test"

// The errors on the page. Next.js keeps an empty alert of its own on every page
export const getAlerts = (page: Page) =>
  page.getByRole("alert").and(page.locator(":not(#__next-route-announcer__)"))
