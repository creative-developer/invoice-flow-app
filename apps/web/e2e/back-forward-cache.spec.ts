import { endSession } from "./support/session"
import { WEB_URL } from "./support/settings"
import { signUp } from "./support/sign-up"
import { expect, test } from "./support/test"

// Chromium keeps a page that is left only in its full version, not in the headless shell
// of the other tests, and only without this switch of Playwright
test.use({
  channel: "chromium",
  launchOptions: { ignoreDefaultArgs: ["--disable-back-forward-cache"] },
})

test("a page that the browser brings back as it was shows nothing of the person", async ({
  page,
  context,
  newPerson,
}) => {
  await signUp(page, newPerson)
  await page.evaluate(() =>
    window.addEventListener("pageshow", ({ persisted }) => {
      const name = document.querySelector("h1")!
      const isShown = name.checkVisibility({ visibilityProperty: true })
      console.log(JSON.stringify({ persisted, isShown, text: name.innerText }))
    })
  )
  await endSession(context)
  // Another site for the browser, though the same server
  await page.goto(`${WEB_URL.replace("localhost", "127.0.0.1")}/reset-password`)

  const cameBack = page.waitForEvent("console", (message) =>
    message.text().startsWith('{"persisted"')
  )
  await page.goBack({ waitUntil: "commit" })
  // The page itself, not a new one: it still has our listener
  expect(JSON.parse((await cameBack).text())).toMatchObject({
    persisted: true,
    isShown: false,
  })
  await expect(page).toHaveURL("/sign-in")
  await expect(page.locator("form")).toBeVisible()
  await expect(page.getByText(newPerson.name)).toHaveCount(0)
})
