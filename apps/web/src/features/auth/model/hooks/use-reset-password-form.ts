import { zodResolver } from "@hookform/resolvers/zod"
import { useRef, type SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import {
  signOut,
  useResetPassword,
} from "@shared/api/generated/endpoints/auth/auth"
import { ApiError } from "@shared/api/http-client"
import { leaveTo } from "@shared/api/session"

import { showFormError } from "../helpers/show-form-error"
import { saveSignInRecord } from "../helpers/sign-in-record"
import {
  resetPasswordFieldTexts,
  resetPasswordSchema,
} from "../schemas/reset-password-schema"

const isLinkExpired = (error: Error | null) =>
  error instanceof ApiError && error.body?.code === "link_expired"

export function useResetPasswordForm(token: string | undefined) {
  const form = useForm({
    resolver: zodResolver(resetPasswordSchema, {
      error: () => resetPasswordFieldTexts.new_password,
    }),
    defaultValues: { new_password: "" },
  })
  // The second press can come before the button is drawn as disabled
  const isSent = useRef(false)

  const reset = useResetPassword({
    mutation: {
      // The reset has ended every session, but the cookies are still here. Signing
      // out clears them in turn with the other tabs. The password is changed even
      // if that fails
      onSuccess: async () => {
        const hasOldSession = await signOut().then(
          () => false,
          () => true
        )
        saveSignInRecord({ reason: "password_reset", hasOldSession })
        leaveTo("/sign-in")
      },
      onError: (error) => {
        isSent.current = false
        if (isLinkExpired(error)) return
        showFormError(form, error, {
          fieldTexts: resetPasswordFieldTexts,
          fieldByCode: {
            password_too_common: "new_password",
            password_too_long: "new_password",
            password_too_short: "new_password",
          },
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => {
      if (isSent.current || !token) return
      isSent.current = true
      reset.mutate({ data: { ...data, token } })
    })(event)

  return {
    form,
    handleSubmit,
    // Until the next page has loaded
    isPending: reset.isPending || reset.isSuccess,
    // The API can tell only when the new password is submitted
    isLinkDead: !token || isLinkExpired(reset.error),
  }
}
