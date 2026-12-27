"use client"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { useSignUpForm } from "../../model/hooks/use-sign-up-form"
import { signUpFieldTexts } from "../../model/schemas/sign-up-schema"
import { AccessLink } from "../access-link"
import { withLinks } from "../with-links"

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
