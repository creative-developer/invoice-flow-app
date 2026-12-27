"use client"

import {
  CircleAlert,
  CircleCheck,
  LoaderCircle,
  UserRoundX,
} from "lucide-react"

import {
  getErrorMessage,
  LINK_FOR_ANOTHER_ACCOUNT,
} from "@shared/api/error-messages"
import { Button } from "@shared/ui/button"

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
          Icon={CircleCheck}
          tone="success"
          title="Email confirmed"
          text="You can now upload invoices and invite people."
        >
          <GoToApp />
        </Outcome>
      )
    case "already_confirmed":
      return (
        <Outcome
          key={state}
          Icon={CircleCheck}
          tone="success"
          title="Your email is already confirmed"
        >
          <GoToApp />
        </Outcome>
      )
    case "another_account":
      return (
        <Outcome
          key={state}
          Icon={UserRoundX}
          tone="info"
          title={
            // On two lines of about the same length, as in the design
            <span className="block text-balance">
              {LINK_FOR_ANOTHER_ACCOUNT}
            </span>
          }
        >
          <GoToApp />
        </Outcome>
      )
    case "dead_link":
      return <DeadConfirmationLink />
    case "failed":
      return (
        <Outcome
          key={state}
          Icon={CircleAlert}
          tone="error"
          title="Confirming your email"
          text={message && <span role="alert">{message}</span>}
        >
          <Button size="touch" className="w-full" onClick={tryAgain}>
            Try again
          </Button>
        </Outcome>
      )
    case "confirming":
      return (
        <Outcome
          key={state}
          Icon={LoaderCircle}
          tone="success"
          isSpinning
          title="Confirming your email"
        />
      )
  }
}
