"use client"

import type { ReactNode, Ref } from "react"

import { cn } from "@shared/lib/utils"

import { useTitleFocus } from "../model/hooks/use-title-focus"
import { pagePlaces } from "./page-places"

type FormPageProps = {
  place: Exclude<keyof typeof pagePlaces, "status">
  title: string
  text: ReactNode
  // Lets the title, and a field if need be, be described by the text
  textId?: string
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

// A page with a form: its title, a line or two under it, and the rest
export function FormPage({
  place,
  title,
  text,
  textId,
  titleRef,
  children,
}: FormPageProps) {
  return (
    <div className={pagePlaces[place]}>
      <h1
        ref={titleRef}
        tabIndex={titleRef ? -1 : undefined}
        aria-describedby={textId}
        className="flex min-h-12 items-center type-h2 outline-none"
      >
        {title}
      </h1>
      <p
        id={textId}
        className="mt-2 py-0.5 type-body wrap-anywhere text-muted-foreground"
      >
        {text}
      </p>
      {children}
    </div>
  )
}

// The same for a page that changes in place. Give each state a `key` of its own
export function FormPageState(props: Omit<FormPageProps, "titleRef">) {
  return <FormPage {...props} titleRef={useTitleFocus()} />
}

type AccessFormProps = {
  onSubmit: (event: React.SubmitEvent) => void
  // Above the fields: an error of the whole form, or why the person is here
  notice?: ReactNode
  className?: string
  children: ReactNode
}

export const AccessForm = ({
  onSubmit,
  notice,
  className,
  children,
}: AccessFormProps) => (
  <form noValidate onSubmit={onSubmit} className={cn("mt-8", className)}>
    {notice && <div className="-mt-4 mb-7">{notice}</div>}
    {children}
  </form>
)
