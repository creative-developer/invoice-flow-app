"use client"

import { useEffect, useRef, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import {
  leaveTo,
  onSessionExpired,
  reloadPage,
  watchSessionChange,
} from "@shared/api/session"

import { SessionCheck } from "./session-check"

export function SignedInOnly({ children }: { children: ReactNode }) {
  const { data: person, error, refetch } = useCurrentPerson()
  const shownPersonId = useRef<string>(undefined)

  useEffect(() => watchSessionChange(), [])
  // To /sign-in as soon as that page exists
  useEffect(() => onSessionExpired(() => leaveTo("/sign-up")), [])

  // The query runs again when the person returns to the tab. If a message from
  // another tab was lost, this still notices that someone else has signed in
  useEffect(() => {
    if (!person) return
    shownPersonId.current ??= person.id
    if (shownPersonId.current !== person.id) reloadPage()
  }, [person])

  // A failed check in the background does not close a page that is already open
  if (person) return children
  // On a 401 the page is already leaving
  const shownError = isNotSignedIn(error) ? null : error
  return <SessionCheck error={shownError} onRetry={() => void refetch()} />
}
