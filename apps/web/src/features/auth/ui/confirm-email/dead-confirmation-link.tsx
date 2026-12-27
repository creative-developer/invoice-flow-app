import { useCurrentPerson } from "@entities/current-person"
import { getErrorMessage } from "@shared/api/error-messages"
import { Button } from "@shared/ui/button"
import { FormNotice } from "@shared/ui/form-notice"

import { useSendConfirmationMessage } from "../../model/hooks/use-send-confirmation-message"
import { Outcome } from "../outcome"
import { GoToApp } from "./go-to-app"

export function DeadConfirmationLink() {
  const { data: person } = useCurrentPerson()
  const { sendMessage, isPending, isSuccess, error } =
    useSendConfirmationMessage()
  const message = error && getErrorMessage(error)

  if (isSuccess) {
    return (
      <Outcome
        key="sent"
        title="Check your email"
        text={
          <>
            We sent a new link to{" "}
            <b className="font-semibold text-foreground">{person?.email}</b>. It
            works for 24 hours.
          </>
        }
      >
        <GoToApp />
      </Outcome>
    )
  }
  return (
    <Outcome
      key="dead"
      title="This link no longer works"
      text="This link has expired or has already been used."
    >
      {message && <FormNotice>{message}</FormNotice>}
      <Button
        size="lg"
        className="w-full"
        disabled={isPending}
        focusableWhenDisabled
        onClick={sendMessage}
      >
        Send a new link
      </Button>
    </Outcome>
  )
}
