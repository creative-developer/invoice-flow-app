import { useQueryClient } from "@tanstack/react-query"
import { useCallback, useEffect, useRef, useState } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { useConfirmEmail as useConfirmEmailRequest } from "@shared/api/generated/endpoints/auth/auth"
import { getReadCurrentPersonQueryKey } from "@shared/api/generated/endpoints/current-person/current-person"
import type { ErrorCode } from "@shared/api/generated/model"
import { ApiError } from "@shared/api/http-client"

const hasCode = (error: Error | null, code: ErrorCode) =>
  error instanceof ApiError && error.body?.code === code

// Uses the link up as soon as the page opens. For a signed-in person only
export function useConfirmEmail(token: string) {
  const queryClient = useQueryClient()
  const { data: person, refetch: readPersonAgain } = useCurrentPerson()
  // React runs effects twice in development, and the link works only once
  const isSent = useRef(false)
  // We could not learn whether the email behind a dead link is confirmed
  const [checkError, setCheckError] = useState<Error | null>(null)

  const request = useConfirmEmailRequest({
    mutation: {
      onSuccess: () => {
        // Not awaited: the email is confirmed even if this fails
        void queryClient.invalidateQueries({
          queryKey: getReadCurrentPersonQueryKey(),
        })
      },
      // The request counts as pending until this ends
      onError: async (error) => {
        // Another tab, or an attempt whose answer was lost, may have used the link
        // since we read the person
        if (hasCode(error, "link_expired")) {
          setCheckError((await readPersonAgain()).error)
        }
        isSent.current = false
      },
    },
  })

  const { mutate } = request
  const confirm = useCallback(() => {
    if (isSent.current) return
    isSent.current = true
    mutate({ data: { token } })
  }, [mutate, token])

  useEffect(() => {
    if (token) confirm()
  }, [confirm, token])

  const error = checkError ?? request.error
  const getState = () => {
    if (token && request.isSuccess) return "confirmed"
    if (hasCode(error, "link_for_another_account")) return "another_account"
    if (!token || hasCode(error, "link_expired")) {
      return person?.email_confirmed ? "already_confirmed" : "dead_link"
    }
    return error ? "failed" : "confirming"
  }

  return {
    state: getState(),
    error,
    tryAgain: () => {
      setCheckError(null)
      confirm()
    },
  } as const
}
