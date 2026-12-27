"use client"

import { LoaderCircle } from "lucide-react"

import { getErrorMessage } from "@shared/api/error-messages"
import { Button } from "@shared/ui/button"
import { FormNotice } from "@shared/ui/form-notice"

import { useConfirmEmail } from "../../model/hooks/use-confirm-email"
import { Outcome } from "../outcome"
import { DeadConfirmationLink } from "./dead-confirmation-link"
import { GoToApp } from "./go-to-app"

// Put it inside `SignedInOnly`. An empty token is a dead link
export function ConfirmEmail({ token }: { token: string }) {
  const { state, error, tryAgain } = useConfirmEmail(token)
  // null for a canceled request: the page is already leaving
  const message = error && getErrorMessage(error)

  switch (state) {
    case "confirmed":
      return (
        <Outcome
          key={state}
          title="Email confirmed"
          text="You can now upload invoices and invite people."
        >
          <GoToApp />
        </Outcome>
      )
    case "already_confirmed":
      return (
        <Outcome key={state} title="Your email is already confirmed">
          <GoToApp />
        </Outcome>
      )
    case "another_account":
      return (
        <Outcome key={state} title="This link is for a different account">
          <GoToApp />
        </Outcome>
      )
    case "dead_link":
      return <DeadConfirmationLink />
    case "failed":
      return (
        <Outcome key={state} title="Confirming your email">
          {message && <FormNotice>{message}</FormNotice>}
          <Button size="lg" className="w-full" onClick={tryAgain}>
            Try again
          </Button>
        </Outcome>
      )
    case "confirming":
      return (
        <Outcome key={state} title="Confirming your email">
          <LoaderCircle
            size={28}
            className="animate-spin text-primary motion-reduce:animate-none"
            aria-hidden
          />
        </Outcome>
      )
  }
}
