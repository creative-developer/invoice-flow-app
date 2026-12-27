import { zodResolver } from "@hookform/resolvers/zod"
import { useRef, type SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import { useRequestPasswordReset } from "@shared/api/generated/endpoints/auth/auth"

import { getCarriedEmail } from "../helpers/carried-email"
import { showFormError } from "../helpers/show-form-error"
import {
  requestPasswordResetFieldTexts,
  requestPasswordResetSchema,
} from "../schemas/request-password-reset-schema"

export function useRequestPasswordResetForm() {
  const form = useForm({
    resolver: zodResolver(requestPasswordResetSchema, {
      error: () => requestPasswordResetFieldTexts.email,
    }),
    defaultValues: { email: getCarriedEmail() },
  })
  // The second press can come before the button is drawn as disabled
  const isSent = useRef(false)

  const request = useRequestPasswordReset({
    mutation: {
      onError: (error) => {
        isSent.current = false
        showFormError(form, error, {
          fieldTexts: requestPasswordResetFieldTexts,
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => {
      if (isSent.current) return
      isSent.current = true
      request.mutate({ data })
    })(event)

  return {
    form,
    handleSubmit,
    isPending: request.isPending,
    // The email of the answered request. The answer does not say whether anyone
    // has signed up with it
    sentTo: request.isSuccess ? request.variables.data.email : null,
    // Back to the form, which keeps the email
    tryAgain: () => {
      isSent.current = false
      request.reset()
    },
  }
}
