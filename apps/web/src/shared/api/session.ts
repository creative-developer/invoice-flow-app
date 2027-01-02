// The session itself is in HttpOnly cookies, which all tabs share and no script
// can read. This file keeps the tabs from getting in each other's way.

const NAME = "session"
const EXPIRED = "session-expired"
const SIGNED_OUT_AT = "signed-out-at"
const SIGNED_IN_AT = "signed-in-at"

let channel: BroadcastChannel | undefined
let isLeavingPage = false

// Created on first use: this file is also loaded on the server
function getChannel() {
  return (channel ??= new BroadcastChannel(NAME))
}

// Everything that sets or clears the session cookies takes turns across the tabs.
// Otherwise a late answer to a refresh could undo a sign-out
export async function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks.request(NAME, action)
}

// Tells the other tabs that someone signed in or out
export function announceSessionChange() {
  getChannel().postMessage(null)
}

// In localStorage, for the tabs that miss the news: one that shows another site, or
// that the browser has put to sleep
export const rememberSignOut = () =>
  localStorage.setItem(SIGNED_OUT_AT, String(Date.now()))
export const rememberSignIn = () =>
  localStorage.setItem(SIGNED_IN_AT, String(Date.now()))

const hasHappenedSince = (key: string, time: number) =>
  Number(localStorage.getItem(key) ?? 0) >= time

// Whether someone has signed out in this browser since that moment. Then a session that
// is gone has not ended by itself
export const hasSignedOutSince = (time: number) =>
  hasHappenedSince(SIGNED_OUT_AT, time)
export const hasSignedInSince = (time: number) =>
  hasHappenedSince(SIGNED_IN_AT, time)

// A full page load, so that nothing of the previous person stays in memory
export function leaveTo(path: string) {
  if (isLeavingPage) return
  isLeavingPage = true
  window.location.replace(path)
}

export function reloadPage() {
  isLeavingPage = true
  window.location.reload()
}

export const isLeaving = () => isLeavingPage

export function reportSessionExpired() {
  window.dispatchEvent(new Event(EXPIRED))
}

export function onSessionExpired(listener: () => void) {
  window.addEventListener(EXPIRED, listener)
  return () => window.removeEventListener(EXPIRED, listener)
}

const hidePage = () => {
  document.documentElement.style.visibility = "hidden"
}

// Reloads the page when it may show the wrong person. `onOtherTab` runs before that
// if someone has signed in or out in another tab
export function watchSessionChange(onOtherTab?: () => void) {
  const tabs = getChannel()
  // The browser can keep a page that is left, and bring it back from its history as it
  // was. Hidden before that, it shows nothing of the person until it has loaded anew
  const onPageHide = (event: PageTransitionEvent) => {
    if (event.persisted) hidePage()
  }
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) reloadPage()
  }
  const onMessage = () => {
    onOtherTab?.()
    reloadPage()
  }
  tabs.addEventListener("message", onMessage)
  window.addEventListener("pagehide", onPageHide)
  window.addEventListener("pageshow", onPageShow)
  return () => {
    tabs.removeEventListener("message", onMessage)
    window.removeEventListener("pagehide", onPageHide)
    window.removeEventListener("pageshow", onPageShow)
  }
}
