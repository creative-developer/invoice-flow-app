import type { Page } from "@playwright/test"

// Remembers whether something was on a page of this tab at any moment, however
// short. Call it before the first page is opened
export async function watchFor(
  page: Page,
  what: { css: string; text?: string }
) {
  await page.addInitScript(({ css, text }) => {
    new MutationObserver(() => {
      const found = [...document.querySelectorAll(css)]
      if (found.some((element) => element.textContent.includes(text ?? ""))) {
        sessionStorage.setItem("e2e-seen", "yes")
      }
    }).observe(document, {
      childList: true,
      characterData: true,
      subtree: true,
    })
  }, what)
  return {
    wasSeen: () =>
      page.evaluate(() => sessionStorage.getItem("e2e-seen") === "yes"),
    forget: () => page.evaluate(() => sessionStorage.removeItem("e2e-seen")),
  }
}
