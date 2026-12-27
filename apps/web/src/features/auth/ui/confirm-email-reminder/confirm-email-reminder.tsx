"use client"

import { Mail } from "lucide-react"
import { useState } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { getErrorMessage } from "@shared/api/error-messages"
import { Button } from "@shared/ui/button"
import { Toast } from "@shared/ui/toast"

import { useSendConfirmationMessage } from "../../model/hooks/use-send-confirmation-message"

// For the pages of a signed-in person. Closed, it is back when the page loads again, so
// put it in a layout, which stays while the person goes from page to page
export function ConfirmEmailReminder() {
  const { data: person } = useCurrentPerson()
  const [isClosed, setIsClosed] = useState(false)
  const { sendMessage, isPending, isSuccess, error } =
    useSendConfirmationMessage()
  const message = error && getErrorMessage(error)

  if (!person || person.email_confirmed || isClosed) return null
  return (
    <Toast
      Icon={Mail}
      title="Confirm your email"
      text={`We sent a link to ${person.email}.`}
      onClose={() => setIsClosed(true)}
    >
      <div className="text-[13px] leading-5 font-medium">
        {/* Here before its text, so that a screen reader notices the change */}
        <p role="status">{isSuccess && "Sent. Check your inbox."}</p>
        {message && (
          <p role="alert" className="text-destructive">
            {message}
          </p>
        )}
      </div>
      <Button
        variant="link"
        size="text"
        disabled={isPending}
        focusableWhenDisabled
        onClick={sendMessage}
      >
        Send again
      </Button>
    </Toast>
  )
}
