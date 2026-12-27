import * as z from "zod"

// What the sign-in page needs to know after a full page load, which clears memory.
// In sessionStorage, so each tab has its own. `returnTo` can hold the token of an
// emailed link: never log the record or put it into an address
const signInRecordSchema = z.discriminatedUnion("reason", [
  z.object({
    reason: z.literal("session_ended"),
    returnTo: z.string(),
    // Only this person returns to the address
    personId: z.string(),
  }),
  // The API decides whose link it is, so anyone who signs in returns to it
  z.object({ reason: z.literal("confirmation_link"), returnTo: z.string() }),
  z.object({
    reason: z.literal("password_reset"),
    // Signing out failed after the reset. The old access token works for up to 10
    // more minutes, so the API still answers who the person is
    hasOldSession: z.boolean().optional(),
  }),
])

export type SignInRecord = z.infer<typeof signInRecordSchema>

const RECORD = "sign-in-record"
// Whom this tab shows. Apart from the record, because it is there while the person
// is signed in, and outlives a reload: the session can end while the page is closed
const SHOWN_PERSON = "shown-person"

export const getCurrentAddress = () =>
  window.location.pathname + window.location.search + window.location.hash

// Call it before `leaveTo("/sign-in")`
export function saveSignInRecord(record: SignInRecord) {
  sessionStorage.removeItem(SHOWN_PERSON)
  sessionStorage.setItem(RECORD, JSON.stringify(record))
}

export function getSignInRecord(): SignInRecord | null {
  try {
    const stored: unknown = JSON.parse(sessionStorage.getItem(RECORD) ?? "null")
    return signInRecordSchema.safeParse(stored).data ?? null
  } catch {
    // Not JSON: someone else has changed it
    return null
  }
}

export function clearSignInRecord() {
  sessionStorage.removeItem(SHOWN_PERSON)
  sessionStorage.removeItem(RECORD)
}

// The person counts as a guest: the reset has ended the session
export function hasOldSession() {
  const record = getSignInRecord()
  return record?.reason === "password_reset" && record.hasOldSession === true
}

// Someone has signed in or out in another tab, so the session is not the old one
export function forgetOldSession() {
  if (hasOldSession()) clearSignInRecord()
}

export const rememberShownPerson = (id: string) =>
  sessionStorage.setItem(SHOWN_PERSON, id)

export const forgetShownPerson = () => sessionStorage.removeItem(SHOWN_PERSON)

// A guest whom this tab has not shown signed in has no session that could end
export function saveEndedSession() {
  const personId = sessionStorage.getItem(SHOWN_PERSON)
  if (!personId) return
  saveSignInRecord({
    reason: "session_ended",
    returnTo: getCurrentAddress(),
    personId,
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
export function takeReturnAddress(personId: string | undefined) {
  const record = getSignInRecord()
  clearSignInRecord()
  if (!record || record.reason === "password_reset") return "/"
  if (record.reason === "session_ended" && record.personId !== personId) {
    return "/"
  }
  return toAddressInApp(record.returnTo) ?? "/"
}
