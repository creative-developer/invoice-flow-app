import { zodResolver } from "@hookform/resolvers/zod"
import type { SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import {
  signOut,
  useResetPassword,
} from "@shared/api/generated/endpoints/auth/auth"
import { hasErrorCode } from "@shared/api/http-client"
import { leaveTo } from "@shared/api/session"

import {
  getPasswordErrorFields,
  showFormError,
} from "../helpers/show-form-error"
import { saveSignInRecord } from "../helpers/sign-in-record"
import {
  resetPasswordFieldTexts,
  resetPasswordSchema,
} from "../schemas/reset-password-schema"
import { useSingleSend } from "./use-single-send"

// The person waits for it, and the password is changed whatever comes of it
const SIGN_OUT_LIMIT = 3000

// Whether it has worked in time. The wait for the turn among the tabs counts too
const signOutInTime = () =>
  Promise.race([
    signOut().then(
      () => true,
      () => false
    ),
    new Promise<false>((resolve) => {
      setTimeout(() => resolve(false), SIGN_OUT_LIMIT)
    }),
  ])

const isLinkExpired = (error: Error | null) =>
  hasErrorCode(error, "link_expired")

export function useResetPasswordForm(token: string | undefined) {
  const form = useForm({
    resolver: zodResolver(resetPasswordSchema, {
      error: () => resetPasswordFieldTexts.new_password,
    }),
    defaultValues: { new_password: "" },
  })
  const { sendOnce, allowAgain } = useSingleSend()

  const reset = useResetPassword({
    mutation: {
      // The reset has ended every session, but the cookies are still here. Signing
      // out clears them in turn with the other tabs. The record comes first: the
      // password is changed even if that fails, or the person leaves meanwhile
      onSuccess: async () => {
        saveSignInRecord({
          reason: "password_reset",
          oldSessionSince: Date.now(),
        })
        if (await signOutInTime())
          saveSignInRecord({ reason: "password_reset" })
        leaveTo("/sign-in")
      },
      onError: (error) => {
        allowAgain()
        if (isLinkExpired(error)) return
        showFormError(form, error, {
          fieldTexts: resetPasswordFieldTexts,
          fieldByCode: {
            ...getPasswordErrorFields("new_password"),
          },
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => {
      if (!token) return
      sendOnce(() => reset.mutate({ data: { ...data, token } }))
    })(event)

  return {
    form,
    handleSubmit,
    // Until the next page has loaded
    isPending: reset.isPending || reset.isSuccess,
    isDone: reset.isSuccess,
    // The API can tell only when the new password is submitted
    isLinkDead: !token || isLinkExpired(reset.error),
  }
}
