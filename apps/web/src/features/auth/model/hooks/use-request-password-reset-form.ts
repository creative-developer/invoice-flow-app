import { zodResolver } from "@hookform/resolvers/zod"
import type { SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import { useRequestPasswordReset } from "@shared/api/generated/endpoints/auth/auth"

import { getCarriedEmail } from "../helpers/carried-email"
import { showFormError } from "../helpers/show-form-error"
import {
  requestPasswordResetFieldTexts,
  requestPasswordResetSchema,
} from "../schemas/request-password-reset-schema"
import { useSingleSend } from "./use-single-send"

export function useRequestPasswordResetForm() {
  const form = useForm({
    resolver: zodResolver(requestPasswordResetSchema, {
      error: () => requestPasswordResetFieldTexts.email,
    }),
    defaultValues: { email: getCarriedEmail() },
  })
  const { sendOnce, allowAgain } = useSingleSend()

  const request = useRequestPasswordReset({
    mutation: {
      onError: (error) => {
        allowAgain()
        showFormError(form, error, {
          fieldTexts: requestPasswordResetFieldTexts,
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => sendOnce(() => request.mutate({ data })))(event)

  return {
    form,
    handleSubmit,
    isPending: request.isPending,
    // The email of the answered request. The answer does not say whether anyone
    // has signed up with it
    sentTo: request.isSuccess ? request.variables.data.email : null,
    // Back to the form, which keeps the email
    tryAgain: () => {
      allowAgain()
      request.reset()
    },
  }
}
