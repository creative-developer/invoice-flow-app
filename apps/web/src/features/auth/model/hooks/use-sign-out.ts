import { useRef, useState } from "react"

import { useSignOut as useSignOutRequest } from "@shared/api/generated/endpoints/auth/auth"
import { leaveTo } from "@shared/api/session"

import { clearSignInRecord } from "../helpers/sign-in-record"

export function useSignOut() {
  const [isAsking, setIsAsking] = useState(false)
  // The second press can come before the button is drawn as disabled
  const isSent = useRef(false)

  const request = useSignOutRequest({
    mutation: {
      onSuccess: () => {
        clearSignInRecord()
        leaveTo("/sign-in")
      },
      onError: () => {
        isSent.current = false
      },
    },
  })

  return {
    isAsking,
    setIsAsking: (next: boolean) => {
      // Closed before the answer, it would look as if nothing was sent
      if (isSent.current) return
      if (next) request.reset()
      setIsAsking(next)
    },
    signOut: () => {
      if (isSent.current) return
      isSent.current = true
      request.mutate()
    },
    // Until the next page has loaded
    isPending: request.isPending || request.isSuccess,
    isFailed: request.isError,
  }
}
