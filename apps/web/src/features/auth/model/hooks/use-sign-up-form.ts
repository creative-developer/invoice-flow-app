import { zodResolver } from "@hookform/resolvers/zod"
import { useRef, type SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import { useSignUp } from "@shared/api/generated/endpoints/auth/auth"
import { leaveTo } from "@shared/api/session"

import { getCarriedEmail } from "../helpers/carried-email"
import { showFormError } from "../helpers/show-form-error"
import { clearSignInRecord } from "../helpers/sign-in-record"
import { signUpFieldTexts, signUpSchema } from "../schemas/sign-up-schema"

export function useSignUpForm() {
  const form = useForm({
    resolver: zodResolver(signUpSchema, {
      error: ({ path }) =>
        signUpFieldTexts[path?.[0] as keyof typeof signUpFieldTexts],
    }),
    defaultValues: { name: "", email: getCarriedEmail(), password: "" },
  })
  // The second press can come before the button is drawn as disabled
  const isSent = useRef(false)

  const signUp = useSignUp({
    mutation: {
      // Signing up also signs the person in
      onSuccess: () => {
        clearSignInRecord()
        leaveTo("/")
      },
      onError: (error) => {
        isSent.current = false
        showFormError(form, error, {
          fieldTexts: signUpFieldTexts,
          fieldByCode: {
            email_taken: "email",
            disposable_email: "email",
            password_too_common: "password",
            password_too_long: "password",
            password_too_short: "password",
          },
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => {
      if (isSent.current) return
      isSent.current = true
      signUp.mutate({ data })
    })(event)

  return {
    form,
    handleSubmit,
    // Until the next page has loaded
    isPending: signUp.isPending || signUp.isSuccess,
  }
}
