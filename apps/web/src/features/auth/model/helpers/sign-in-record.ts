import * as z from "zod"

import { hasSignedInSince, hasSignedOutSince } from "@shared/api/session"

// What the sign-in page needs to know after a full page load, which clears memory.
// In sessionStorage, so each tab has its own. `returnTo` can hold the token of an
// emailed link: never log the record or put it into an address
const signInRecordSchema = z.discriminatedUnion("reason", [
  z.object({
    reason: z.literal("session_ended"),
    returnTo: z.string(),
    // Only this person returns to the address
    personId: z.string(),
    // When we last knew that they were signed in
    shownAt: z.number(),
  }),
  // The API decides whose link it is, so anyone who signs in returns to it
  z.object({ reason: z.literal("confirmation_link"), returnTo: z.string() }),
  z.object({
    reason: z.literal("password_reset"),
    // Set until signing out after the reset has worked. The old access token works
    // for up to 10 more minutes, so the API still answers who the person is
    oldSessionSince: z.number().optional(),
  }),
])

export type SignInRecord = z.infer<typeof signInRecordSchema>

const RECORD = "sign-in-record"
// Whom this tab shows, and when. Apart from the record, because it is there while the
// person is signed in, and outlives a reload: the session can end while the page is closed
const SHOWN_PERSON = "shown-person"
const shownPersonSchema = z.object({ id: z.string(), at: z.number() })
// The address of a confirmation link that has nothing left to do. Holds its token
const FINISHED_LINK = "finished-link"

const OLD_SESSION_LIFE = 10 * 60 * 1000

export const getCurrentAddress = () =>
  window.location.pathname + window.location.search + window.location.hash

// Call it before `leaveTo("/sign-in")`. The tab shows nobody from now on
export function saveSignInRecord(record: SignInRecord) {
  clearSignInRecord()
  sessionStorage.setItem(RECORD, JSON.stringify(record))
}

function readStored<T>(key: string, schema: z.ZodType<T>): T | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(key) ?? "null")
    return schema.safeParse(stored).data ?? null
  } catch {
    // Not JSON: someone else has changed it
    return null
  }
}

export function getSignInRecord(): SignInRecord | null {
  const record = readStored(RECORD, signInRecordSchema)
  // The person has signed in again since, and out: nothing to come back to
  const isOutOfDate =
    record?.reason === "session_ended" && hasSignedOutSince(record.shownAt)
  return isOutOfDate ? null : record
}

// Also forgets whom the tab shows
export function clearSignInRecord() {
  sessionStorage.removeItem(SHOWN_PERSON)
  sessionStorage.removeItem(FINISHED_LINK)
  sessionStorage.removeItem(RECORD)
}

// The person counts as a guest: the reset has ended the session
export function hasOldSession() {
  const record = getSignInRecord()
  if (record?.reason !== "password_reset") return false
  const { oldSessionSince } = record
  return (
    oldSessionSince !== undefined &&
    Date.now() < oldSessionSince + OLD_SESSION_LIFE &&
    // In another tab, whose message this one has missed
    !hasSignedInSince(oldSessionSince)
  )
}

// Someone has signed in or out in another tab, so the session is not the old one
export function forgetOldSession() {
  if (hasOldSession()) clearSignInRecord()
}

// `at` is when the API said who it is
export function rememberShownPerson(id: string, at: number) {
  // Signed in, perhaps in another tab, the person needs no reason to sign in. After a
  // reset they still do
  if (!hasOldSession()) sessionStorage.removeItem(RECORD)
  sessionStorage.setItem(SHOWN_PERSON, JSON.stringify({ id, at }))
}

const getShownPerson = () => readStored(SHOWN_PERSON, shownPersonSchema)

// The email is confirmed, or the link is dead: nobody has to return to this address. A
// link for another account is not finished, its holder can still sign in and use it
export const rememberFinishedLink = () =>
  sessionStorage.setItem(FINISHED_LINK, getCurrentAddress())

export const isLinkFinished = () =>
  sessionStorage.getItem(FINISHED_LINK) === getCurrentAddress()

// A guest whom this tab has not shown signed in has no session that could end
export function saveEndedSession() {
  const shown = getShownPerson()
  if (!shown) return
  clearSignInRecord()
  // They ended it themselves, in another tab
  if (hasSignedOutSince(shown.at)) return
  saveSignInRecord({
    reason: "session_ended",
    returnTo: getCurrentAddress(),
    personId: shown.id,
    shownAt: shown.at,
  })
}

function toAddressInApp(address: string) {
  const { origin } = window.location
  try {
    const url = new URL(address, origin)
    // The whole address: a path such as "//example.com" alone leads out of the app
    return url.origin === origin ? url.href : null
  } catch {
    return null
  }
}

// Where to go now that this person is signed in. Clears the record
export function takeReturnAddress(personId?: string) {
  const record = getSignInRecord()
  clearSignInRecord()
  if (!record || record.reason === "password_reset") return "/"
  if (record.reason === "session_ended" && record.personId !== personId) {
    return "/"
  }
  return toAddressInApp(record.returnTo) ?? "/"
}
