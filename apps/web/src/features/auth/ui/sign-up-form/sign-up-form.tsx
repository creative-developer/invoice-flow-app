"use client"

import type { ReactNode } from "react"

import { SUPPORT_EMAIL } from "@shared/config/support"
import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { useSignUpForm } from "../../model/hooks/use-sign-up-form"
import { signUpFieldTexts } from "../../model/schemas/sign-up-schema"
import { AccessLink } from "../access-link"

export function SignUpForm() {
  const { form, handleSubmit, isPending } = useSignUpForm()
  const { errors } = form.formState
  const getEmail = () => form.getValues("email")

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
        error={withLinks(errors.email?.message, getEmail)}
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
      <p className="pt-2 text-center text-sm font-medium text-muted-foreground">
        Already have an account?{" "}
        <AccessLink href="/sign-in" getEmail={getEmail}>
          Sign in
        </AccessLink>
      </p>
    </form>
  )
}

// Turns the words of an error that lead somewhere into links
function withLinks(message: string | undefined, getEmail: () => string) {
  if (message?.includes(SUPPORT_EMAIL)) {
    return replaceText(
      message,
      SUPPORT_EMAIL,
      <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold underline">
        {SUPPORT_EMAIL}
      </a>
    )
  }
  // The error of a taken email. "reset your password" has no page yet
  if (message?.includes("Sign in")) {
    return replaceText(
      message,
      "Sign in",
      <AccessLink
        href="/sign-in"
        getEmail={getEmail}
        className="text-inherit underline"
      >
        Sign in
      </AccessLink>
    )
  }
  return message
}

function replaceText(message: string, text: string, link: ReactNode) {
  const [before, after] = message.split(text)
  return (
    <>
      {before}
      {link}
      {after}
    </>
  )
}
