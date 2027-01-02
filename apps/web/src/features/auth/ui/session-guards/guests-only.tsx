"use client"

import { useEffect, useState, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import { isLeaving, leaveTo, watchSessionChange } from "@shared/api/session"

import {
  forgetOldSession,
  hasOldSession,
  takeReturnAddress,
} from "../../model/helpers/sign-in-record"
import { SessionCheck } from "./session-check"
import { useRetry } from "./use-retry"

export function GuestsOnly({ children }: { children: ReactNode }) {
  const { data: person, error, refetch } = useCurrentPerson()
  // Remembered, because the query is "pending" again each time it repeats, and
  // removing the form would lose what the person has typed
  const [isGuest, setIsGuest] = useState(false)
  if (!isGuest && isNotSignedIn(error)) setIsGuest(true)
  // Remembered too, because signing in clears the record before the page has changed
  const [isAfterReset, setIsAfterReset] = useState(false)
  if (person && !isAfterReset && hasOldSession()) setIsAfterReset(true)

  useEffect(() => watchSessionChange(forgetOldSession), [])
  useEffect(() => {
    // While the next page is loading, the record is for that page
    if (person && !isAfterReset && !isLeaving()) {
      leaveTo(takeReturnAddress(person.id))
    }
  }, [person, isAfterReset])

  const isOpen = isAfterReset || (isGuest && !person)
  const retry = useRetry(refetch, isOpen)

  if (isOpen) return children
  return <SessionCheck isAccessScreen error={error} onRetry={retry} />
}
