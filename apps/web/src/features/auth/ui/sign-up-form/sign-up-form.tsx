"use client"

import { SUPPORT_EMAIL } from "@shared/config/support"
import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { useSignUpForm } from "../../model/hooks/use-sign-up-form"
import { signUpFieldTexts } from "../../model/schemas/sign-up-schema"

export function SignUpForm() {
  const { form, handleSubmit, isPending } = useSignUpForm()
  const { errors } = form.formState

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {errors.root?.api && <FormNotice>{errors.root.api.message}</FormNotice>}
      <Field
        label="Full name"
        autoComplete="name"
        error={errors.name?.message}
        {...form.register("name")}
      />
      <Field
        label="Email address"
        type="email"
        autoComplete="email"
        error={withSupportLink(errors.email?.message)}
        {...form.register("email")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="new-password"
        hint={signUpFieldTexts.password}
        error={errors.password?.message}
        {...form.register("password")}
      />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={isPending}
        focusableWhenDisabled
      >
        Sign up free
      </Button>
    </form>
  )
}

function withSupportLink(message: string | undefined) {
  if (!message?.includes(SUPPORT_EMAIL)) return message
  const [before, after] = message.split(SUPPORT_EMAIL)
  return (
    <>
      {before}
      <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
        {SUPPORT_EMAIL}
      </a>
      {after}
    </>
  )
}
