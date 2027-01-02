"use client"

import { useState, useSyncExternalStore, type ReactNode, type Ref } from "react"

import { cn } from "@shared/lib/utils"
import { Button } from "@shared/ui/button"
import { FormNotice } from "@shared/ui/form-notice"

import { useTitleFocus } from "../model/hooks/use-title-focus"
import { pagePlaces } from "./page-places"

type FormPageProps = {
  place: Exclude<keyof typeof pagePlaces, "status">
  title: string
  text: ReactNode
  // Lets the title, and a field if need be, be described by the text
  textId?: string
  // Something else that describes the title
  titleNoteId?: string
  titleRef?: Ref<HTMLHeadingElement>
  children: ReactNode
}

// A page with a form: its title, a line or two under it, and the rest
export function FormPage({
  place,
  title,
  text,
  textId,
  titleNoteId = textId,
  titleRef,
  children,
}: FormPageProps) {
  return (
    <div className={pagePlaces[place]}>
      <h1
        ref={titleRef}
        tabIndex={titleRef ? -1 : undefined}
        aria-describedby={titleNoteId}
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
  // An error of the whole form. Above the fields, in place of the notice
  error?: ReactNode
  // Why the person is here. After the first error it does not come back
  notice?: ReactNode
  className?: string
  children: ReactNode
}

export const AccessForm = ({
  onSubmit,
  error,
  notice,
  className,
  children,
}: AccessFormProps) => {
  // The error goes away while the form is sent again. The notice would appear in its
  // place for that moment
  const [hasFailed, setHasFailed] = useState(false)
  if (error && !hasFailed) setHasFailed(true)
  const message = error ? (
    <FormNotice>{error}</FormNotice>
  ) : (
    !hasFailed && notice
  )
  return (
    // "post": should the browser ever send the form itself, a password must not get into
    // the address
    <form
      method="post"
      noValidate
      onSubmit={onSubmit}
      className={cn("mt-8", className)}
    >
      {message && <div className="-mt-4 mb-7">{message}</div>}
      {children}
    </form>
  )
}

const subscribeToNothing = () => () => {}

type SubmitButtonProps = {
  isLoading: boolean
  className: string
  children: string
}

// Disabled until the scripts can take the form: before that the browser would send it
// itself, also on Enter. It looks disabled only if they are late
export function SubmitButton({ className, ...props }: SubmitButtonProps) {
  const isReady = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false
  )
  return (
    <Button
      type="submit"
      size="touch"
      disabled={!isReady}
      className={cn("w-full", !isReady && "animate-late-disabled", className)}
      {...props}
    />
  )
}
