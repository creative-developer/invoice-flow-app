"use client"

import { CircleAlert, CircleCheck, Clock3, Mail } from "lucide-react"
import { useEffect, useRef, useState } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { getErrorLines } from "@shared/api/error-messages"
import { hasErrorCode } from "@shared/api/http-client"
import { Button } from "@shared/ui/button"
import { Toast, ToastMessage } from "@shared/ui/toast"

import { focusPageTitle } from "../../model/helpers/focus-page-title"
import { useSendConfirmationMessage } from "../../model/hooks/use-send-confirmation-message"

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

  const message = error && getErrorLines(error)
  const getState = () => {
    if (isSuccess) return "sent"
    if (!message) return "asking"
    return hasErrorCode(error, "too_many_attempts") ? "tooSoon" : "failed"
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
      onClose={() => {
        setIsClosed(true)
        // The pressed button goes away with the toast
        focusPageTitle()
      }}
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
          <ToastMessage {...message} />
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
