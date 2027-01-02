import { useState } from "react"

import { useSignOut as useSignOutRequest } from "@shared/api/generated/endpoints/auth/auth"
import { leaveTo } from "@shared/api/session"

import { clearSignInRecord } from "../helpers/sign-in-record"
import { useSingleSend } from "./use-single-send"

export function useSignOut() {
  const [isAsking, setIsAsking] = useState(false)
  const { isSent, sendOnce, allowAgain } = useSingleSend()

  const request = useSignOutRequest({
    mutation: {
      onSuccess: () => {
        clearSignInRecord()
        leaveTo("/sign-in")
      },
      onError: allowAgain,
    },
  })

  return {
    isAsking,
    setIsAsking: (next: boolean) => {
      // Closed before the answer, it would look as if nothing was sent
      if (isSent()) return
      if (next) request.reset()
      setIsAsking(next)
    },
    signOut: () => sendOnce(() => request.mutate()),
    // Until the next page has loaded
    isPending: request.isPending || request.isSuccess,
    isFailed: request.isError,
  }
}
