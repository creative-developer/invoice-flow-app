import { useRef } from "react"

import { useSendConfirmationMessage as useSendConfirmationMessageRequest } from "@shared/api/generated/endpoints/auth/auth"

// Sends the message with the confirmation link again. The previous link stops working
export function useSendConfirmationMessage() {
  // The second press can come before the button is drawn as disabled
  const isSent = useRef(false)

  const request = useSendConfirmationMessageRequest({
    mutation: {
      onSettled: () => {
        isSent.current = false
      },
    },
  })

  return {
    sendMessage: () => {
      if (isSent.current) return
      isSent.current = true
      request.mutate()
    },
    isPending: request.isPending,
    isSuccess: request.isSuccess,
    error: request.error,
  }
}
