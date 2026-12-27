import { zodResolver } from "@hookform/resolvers/zod"
import type { SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import { formatWait, linkWords } from "@shared/api/error-messages"
import { useSignIn } from "@shared/api/generated/endpoints/auth/auth"
import type { ErrorResponse } from "@shared/api/generated/model"
import { leaveTo } from "@shared/api/session"

import { getCarriedEmail } from "../helpers/carried-email"
import { showFormError } from "../helpers/show-form-error"
import { getSignInRecord, takeReturnAddress } from "../helpers/sign-in-record"
import { signInFieldTexts, signInSchema } from "../schemas/sign-in-schema"
import { useSingleSend } from "./use-single-send"

// Only the same person returns to the page of an ended session, and the answer to a
// sign-in does not say who it is. `GuestsOnly` on the sign-in page finds out: it repeats
// a failed read, and sends them on
const getNextAddress = () =>
  getSignInRecord()?.reason === "session_ended"
    ? "/sign-in"
    : takeReturnAddress()

// A reset also ends the block
const getBlockedText = ({ retry_after }: ErrorResponse) =>
  `Too many attempts. ${
    retry_after === null
      ? "Please try again later"
      : `Try again in ${formatWait(retry_after)}`
  }, or ${linkWords.resetPassword}.`

export function useSignInForm() {
  const form = useForm({
    resolver: zodResolver(signInSchema, {
      error: ({ path }) =>
        signInFieldTexts[path?.[0] as keyof typeof signInFieldTexts],
    }),
    defaultValues: {
      email: getCarriedEmail(),
      password: "",
      remember_me: false,
    },
  })
  const { sendOnce, allowAgain } = useSingleSend()

  const signIn = useSignIn({
    mutation: {
      onSuccess: () => leaveTo(getNextAddress()),
      onError: (error) => {
        allowAgain()
        showFormError(form, error, {
          fieldTexts: signInFieldTexts,
          fieldByCode: { wrong_email_or_password: "password" },
          messages: { too_many_attempts: getBlockedText },
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => sendOnce(() => signIn.mutate({ data })))(event)

  return {
    form,
    handleSubmit,
    // Until the next page has loaded
    isPending: signIn.isPending || signIn.isSuccess,
  }
}
