"use client"

import { useEffect, useState, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import { leaveTo, watchSessionChange } from "@shared/api/session"

import {
  forgetOldSession,
  hasOldSession,
  takeReturnAddress,
} from "../../model/helpers/sign-in-record"
import { SessionCheck } from "./session-check"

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
    if (person && !isAfterReset) leaveTo(takeReturnAddress(person.id))
  }, [person, isAfterReset])

  if (isAfterReset || (isGuest && !person)) return children
  return (
    <SessionCheck isAccessScreen error={error} onRetry={() => void refetch()} />
  )
}
