import { zodResolver } from "@hookform/resolvers/zod"
import { useRef, type SubmitEvent } from "react"
import { useForm } from "react-hook-form"

import { useSignIn } from "@shared/api/generated/endpoints/auth/auth"
import { readCurrentPerson } from "@shared/api/generated/endpoints/current-person/current-person"
import { leaveTo } from "@shared/api/session"

import { getCarriedEmail } from "../helpers/carried-email"
import { showFormError } from "../helpers/show-form-error"
import { getSignInRecord, takeReturnAddress } from "../helpers/sign-in-record"
import { signInFieldTexts, signInSchema } from "../schemas/sign-in-schema"

// The answer to a sign-in does not say who has signed in, so ask only when it matters.
// The person is signed in even if this fails: they start at the home page
async function readPersonToCompare() {
  if (getSignInRecord()?.reason !== "session_ended") return undefined
  const person = await readCurrentPerson().catch(() => undefined)
  return person?.id
}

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
  // The second press can come before the button is drawn as disabled
  const isSent = useRef(false)

  const signIn = useSignIn({
    mutation: {
      onSuccess: async () => {
        const personId = await readPersonToCompare()
        leaveTo(takeReturnAddress(personId))
      },
      onError: (error) => {
        isSent.current = false
        showFormError(form, error, {
          fieldTexts: signInFieldTexts,
          fieldByCode: { wrong_email_or_password: "password" },
        })
      },
    },
  })

  const handleSubmit = (event: SubmitEvent) =>
    form.handleSubmit((data) => {
      if (isSent.current) return
      isSent.current = true
      signIn.mutate({ data })
    })(event)

  return {
    form,
    handleSubmit,
    // Until the next page has loaded
    isPending: signIn.isPending || signIn.isSuccess,
  }
}
