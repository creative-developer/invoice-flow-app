import { expect, type Page } from "@playwright/test"

export const PHONE = { width: 390, height: 844 }

export const expectToFitPhone = async (page: Page) =>
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBeLessThanOrEqual(PHONE.width)
