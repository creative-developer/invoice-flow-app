"use client"

import { useCurrentPerson } from "@entities/current-person"

// A placeholder until the invoice list
export function HomeScreen() {
  const { data: person } = useCurrentPerson()
  return (
    <h1 className="text-[28px] leading-9 font-bold tracking-tight break-words sm:text-3xl">
      {person?.name}
    </h1>
  )
}
