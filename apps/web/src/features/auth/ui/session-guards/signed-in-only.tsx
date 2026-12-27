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
  getCurrentAddress,
  hasShownPersonHere,
  rememberShownPerson,
  saveEndedSession,
  saveSignInRecord,
} from "../../model/helpers/sign-in-record"
import { SessionCheck } from "./session-check"

type SignedInOnlyProps = {
  // The page of an emailed link: a guest is told why to sign in, and whoever signs in
  // returns to it. Without it, and once the link has been open for a signed-in person,
  // only an ended session brings that person back
  signInReason?: "confirmation_link"
  children: ReactNode
}

export function SignedInOnly({ signInReason, children }: SignedInOnlyProps) {
  const { data: person, dataUpdatedAt, error, refetch } = useCurrentPerson()
  const personId = person?.id
  const shownPersonId = useRef<string>(undefined)
  const [hasEnded, setHasEnded] = useState(false)

  useEffect(() => watchSessionChange(), [])
  useEffect(
    () =>
      onSessionExpired(() => {
        if (signInReason && !hasShownPersonHere()) {
          saveSignInRecord({
            reason: signInReason,
            returnTo: getCurrentAddress(),
          })
        } else saveEndedSession()
        setHasEnded(true)
        leaveTo("/sign-in")
      }),
    [signInReason]
  )

  // The query runs again when the person returns to the tab. If a message from
  // another tab was lost, this still notices that someone else has signed in
  useEffect(() => {
    if (!personId) return
    shownPersonId.current ??= personId
    if (shownPersonId.current === personId) {
      rememberShownPerson(personId, dataUpdatedAt)
    } else reloadPage()
  }, [personId, dataUpdatedAt])

  // A failed check in the background does not close a page that is already open
  if (person && !hasEnded) return children
  // On a 401 the page is already leaving
  const shownError = isNotSignedIn(error) ? null : error
  return (
    <SessionCheck
      isAccessScreen={Boolean(signInReason)}
      error={shownError}
      onRetry={() => void refetch()}
    />
  )
}
