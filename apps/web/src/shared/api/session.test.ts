import { afterEach, beforeEach, expect, test, vi } from "vitest"

import { isLeaving, watchSessionChange } from "./session"

const page = document.documentElement
const reload = vi.fn()
let stop = () => {}

beforeEach(() => {
  // jsdom cannot load a page, and does not let us replace only its `location`
  vi.stubGlobal("window", {
    addEventListener: window.addEventListener.bind(window),
    removeEventListener: window.removeEventListener.bind(window),
    location: { reload },
  })
  stop = watchSessionChange()
})
afterEach(() => {
  stop()
  vi.unstubAllGlobals()
  page.removeAttribute("style")
  reload.mockClear()
})

const send = (type: "pagehide" | "pageshow", persisted: boolean) =>
  dispatchEvent(new PageTransitionEvent(type, { persisted }))

test("a page that opens, and closes for good, is neither hidden nor reloaded", () => {
  send("pageshow", false)
  send("pagehide", false)

  expect(page).toBeVisible()
  expect(reload).not.toHaveBeenCalled()
})

test("a page that the browser keeps is hidden, and reloaded when it is back", () => {
  send("pagehide", true)
  expect(page).not.toBeVisible()
  expect(reload).not.toHaveBeenCalled()

  send("pageshow", true)
  expect(reload).toHaveBeenCalledOnce()
  expect(isLeaving()).toBe(true)
  // Until it has loaded anew
  expect(page).not.toBeVisible()
})
