import { zodResolver } from "@hookform/resolvers/zod"
import type { SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import { useSignUp } from "@shared/api/generated/endpoints/auth/auth"
import { leaveTo } from "@shared/api/session"

import { getCarriedEmail } from "../helpers/carried-email"
import {
  getPasswordErrorFields,
  showFormError,
} from "../helpers/show-form-error"
import { clearSignInRecord } from "../helpers/sign-in-record"
import { signUpFieldTexts, signUpSchema } from "../schemas/sign-up-schema"
import { useSingleSend } from "./use-single-send"

export function useSignUpForm() {
  const form = useForm({
    resolver: zodResolver(signUpSchema, {
      error: ({ path }) =>
        signUpFieldTexts[path?.[0] as keyof typeof signUpFieldTexts],
    }),
    defaultValues: { name: "", email: getCarriedEmail(), password: "" },
  })
  const { sendOnce, allowAgain } = useSingleSend()

  const signUp = useSignUp({
    mutation: {
      // Signing up also signs the person in
      onSuccess: () => {
        clearSignInRecord()
        leaveTo("/")
      },
      onError: (error) => {
        allowAgain()
        showFormError(form, error, {
          fieldTexts: signUpFieldTexts,
          fieldByCode: {
            email_taken: "email",
            disposable_email: "email",
            ...getPasswordErrorFields("password"),
          },
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => sendOnce(() => signUp.mutate({ data })))(event)

  return {
    form,
    handleSubmit,
    // Until the next page has loaded
    isPending: signUp.isPending || signUp.isSuccess,
  }
}
