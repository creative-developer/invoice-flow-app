"use client"

import { useCurrentPerson } from "@entities/current-person"
import { SignOutButton } from "@features/auth"

// A placeholder until the invoice list
export function HomeScreen() {
  const { data: person } = useCurrentPerson()
  return (
    <>
      <h1 className="mb-6 type-h2 break-words outline-none">{person?.name}</h1>
      <SignOutButton />
    </>
  )
}
