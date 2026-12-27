"use client"

import { CircleAlert, CircleCheck, Clock3, Mail } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { getErrorMessage } from "@shared/api/error-messages"
import { ApiError } from "@shared/api/http-client"
import { Button } from "@shared/ui/button"
import { Toast, ToastMessage } from "@shared/ui/toast"

import { useSendConfirmationMessage } from "../../model/hooks/use-send-confirmation-message"

// "Too many attempts. Try again in 1 minute." stands on two lines
function splitMessage(message: string) {
  const end = message.indexOf(". ") + 1
  return { title: message.slice(0, end), text: message.slice(end + 1) }
}

const looks = {
  asking: { Icon: Mail, iconClassName: "text-primary" },
  sent: { Icon: CircleCheck, iconClassName: "text-success" },
  tooSoon: { Icon: Clock3, iconClassName: "text-warning" },
  failed: { Icon: CircleAlert, iconClassName: "text-destructive" },
}

// For the pages of a signed-in person. Closed, it is back when the page loads again, so
// put it in a layout, which stays while the person goes from page to page
export function ConfirmEmailReminder() {
  const { data: person } = useCurrentPerson()
  const [isClosed, setIsClosed] = useState(false)
  const { sendMessage, isPending, isSuccess, error } =
    useSendConfirmationMessage()
  const toast = useRef<HTMLElement>(null)

  const message = error && getErrorMessage(error)
  const getState = () => {
    if (isSuccess) return "sent"
    if (!message) return "asking"
    const isTooSoon =
      error instanceof ApiError && error.body?.code === "too_many_attempts"
    return isTooSoon ? "tooSoon" : "failed"
  }
  const state = getState()
  const canSend = state === "asking" || state === "failed"

  useEffect(() => {
    // The pressed button has gone, and the focus with it
    if (!canSend && document.activeElement === document.body) {
      toast.current?.focus({ preventScroll: true })
    }
  }, [canSend])

  if (!person || person.email_confirmed || isClosed) return null
  return (
    <Toast
      ref={toast}
      label="Confirm your email"
      {...looks[state]}
      onClose={() => setIsClosed(true)}
    >
      {state === "asking" && (
        <ToastMessage
          title="Confirm your email"
          text={`We sent a link to ${person.email}.`}
        />
      )}
      {/* Here before its text, so that a screen reader notices the change */}
      <div role="status">
        {state === "sent" && (
          <ToastMessage title="Sent." text="Check your inbox." />
        )}
      </div>
      {message && (
        <div role="alert">
          <ToastMessage {...splitMessage(message)} />
        </div>
      )}
      {canSend && (
        <Button
          variant="link"
          size="text"
          className="mt-2.5 flex"
          isLoading={isPending}
          onClick={sendMessage}
        >
          Send again
        </Button>
      )}
    </Toast>
  )
}
