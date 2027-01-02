"use client"

import { useEffect, useRef, useState, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import {
  isLeaving,
  leaveTo,
  onSessionExpired,
  reloadPage,
  watchSessionChange,
} from "@shared/api/session"

import {
  getCurrentAddress,
  isLinkFinished,
  rememberShownPerson,
  saveEndedSession,
  saveSignInRecord,
} from "../../model/helpers/sign-in-record"
import { SessionCheck } from "./session-check"
import { useRetry } from "./use-retry"

type SignedInOnlyProps = {
  // The page of an emailed link: a guest is told why to sign in, and whoever signs in
  // returns to it. Without it, and once the link has nothing left to do, only an ended
  // session brings that same person back
  signInReason?: "confirmation_link"
  children: ReactNode
}

export function SignedInOnly({ signInReason, children }: SignedInOnlyProps) {
  const { data: person, dataUpdatedAt, error, refetch } = useCurrentPerson()
  const personId = person?.id
  const shownPersonId = useRef<string>(undefined)
  const [hasEnded, setHasEnded] = useState(false)
  const isOpen = Boolean(person) && !hasEnded
  const retry = useRetry(refetch, isOpen)

  useEffect(() => watchSessionChange(), [])
  useEffect(
    () =>
      onSessionExpired(() => {
        setHasEnded(true)
        // Requests refused together each report it, and the first has saved the record.
        // After a sign-out there is nothing to save
        if (isLeaving()) return
        if (signInReason && !isLinkFinished()) {
          saveSignInRecord({
            reason: signInReason,
            returnTo: getCurrentAddress(),
          })
        } else saveEndedSession()
        leaveTo("/sign-in")
      }),
    [signInReason]
  )

  // The query runs again when the person returns to the tab. If a message from
  // another tab was lost, this still notices that someone else has signed in
  useEffect(() => {
    // A late answer, while the next page is loading, is about a session that is over
    if (!personId || isLeaving()) return
    shownPersonId.current ??= personId
    if (shownPersonId.current === personId) {
      rememberShownPerson(personId, dataUpdatedAt)
    } else reloadPage()
  }, [personId, dataUpdatedAt])

  // A failed check in the background does not close a page that is already open
  if (isOpen) return children
  // On a 401 the page is already leaving
  const shownError = isNotSignedIn(error) ? null : error
  return (
    <SessionCheck
      isAccessScreen={Boolean(signInReason)}
      error={shownError}
      onRetry={retry}
    />
  )
}
