"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import {
  leaveTo,
  onSessionExpired,
  reloadPage,
  watchSessionChange,
} from "@shared/api/session"

import {
  forgetShownPerson,
  rememberShownPerson,
  saveEndedSession,
} from "../../model/helpers/sign-in-record"
import { SessionCheck } from "./session-check"

export function SignedInOnly({ children }: { children: ReactNode }) {
  const { data: person, error, refetch } = useCurrentPerson()
  const personId = person?.id
  const shownPersonId = useRef<string>(undefined)
  const [hasEnded, setHasEnded] = useState(false)

  // Signed out in another tab, the session has not ended by itself
  useEffect(() => watchSessionChange(forgetShownPerson), [])
  useEffect(
    () =>
      onSessionExpired(() => {
        saveEndedSession()
        setHasEnded(true)
        leaveTo("/sign-in")
      }),
    []
  )

  // The query runs again when the person returns to the tab. If a message from
  // another tab was lost, this still notices that someone else has signed in
  useEffect(() => {
    if (!personId) return
    shownPersonId.current ??= personId
    if (shownPersonId.current === personId) rememberShownPerson(personId)
    else reloadPage()
  }, [personId])

  // A failed check in the background does not close a page that is already open
  if (person && !hasEnded) return children
  // On a 401 the page is already leaving
  const shownError = isNotSignedIn(error) ? null : error
  return <SessionCheck error={shownError} onRetry={() => void refetch()} />
}
