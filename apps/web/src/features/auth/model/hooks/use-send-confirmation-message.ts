import { useSendConfirmationMessage as useSendConfirmationMessageRequest } from "@shared/api/generated/endpoints/auth/auth"

import { useSingleSend } from "./use-single-send"

// Sends the message with the confirmation link again. The previous link stops working
export function useSendConfirmationMessage() {
  const { sendOnce, allowAgain } = useSingleSend()

  const request = useSendConfirmationMessageRequest({
    mutation: {
      onSettled: allowAgain,
    },
  })

  return {
    sendMessage: () => sendOnce(() => request.mutate()),
    isPending: request.isPending,
    isSuccess: request.isSuccess,
    error: request.error,
  }
}
