"use client"

import { useEffect, useId, useRef, type ReactNode } from "react"

type PageHeadingProps = {
  title: string
  // For a screen that takes the place of another one without a page load. The focus
  // moves here, so that a screen reader says what has changed
  isFocused?: boolean
  // The text under the title
  children: ReactNode
}

export function PageHeading({
  title,
  isFocused = false,
  children,
}: PageHeadingProps) {
  const id = useId()
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (isFocused) heading.current?.focus()
  }, [isFocused])

  return (
    <>
      <h1
        ref={heading}
        tabIndex={-1}
        aria-describedby={id}
        className="text-[28px] leading-9 font-bold tracking-tight outline-none sm:text-3xl"
      >
        {title}
      </h1>
      <p
        id={id}
        className="mt-3 mb-8 text-sm leading-6 break-words text-muted-foreground"
      >
        {children}
      </p>
    </>
  )
}
