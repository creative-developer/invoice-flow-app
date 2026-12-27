"use client"

import { useState } from "react"

import { Button } from "@shared/ui/button"
import { CheckboxRow } from "@shared/ui/checkbox-row"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { getSignInRecord } from "../../model/helpers/sign-in-record"
import { useSignInForm } from "../../model/hooks/use-sign-in-form"
import { AccessLink } from "../access-link"
import { withLinks } from "../with-links"
import { SignInNotice } from "./sign-in-notice"

export function SignInForm() {
  const { form, handleSubmit, isPending } = useSignInForm()
  const { errors } = form.formState
  // Kept, because the record is cleared before the next page has loaded
  const [reason] = useState(() => getSignInRecord()?.reason)
  const getEmail = () => form.getValues("email")

  return (
    <form noValidate onSubmit={handleSubmit} className="space-y-5">
      {errors.root?.api ? (
        <FormNotice>{withLinks(errors.root.api.message, getEmail)}</FormNotice>
      ) : (
        reason && <SignInNotice reason={reason} />
      )}
      <Field
        label="Email address"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...form.register("email")}
      />
      <Field
        label="Password"
        type="password"
        autoComplete="current-password"
        error={errors.password?.message}
        aside={
          <AccessLink
            href="/request-password-reset"
            getEmail={getEmail}
            className="text-[13px]"
          >
            Forgot password?
          </AccessLink>
        }
        {...form.register("password")}
      />
      <CheckboxRow
        label="Remember me for 30 days"
        {...form.register("remember_me")}
      />
      <Button
        type="submit"
        size="lg"
        className="w-full"
        disabled={isPending}
        focusableWhenDisabled
      >
        Sign in
      </Button>
      <p className="pt-2 text-center text-sm font-medium text-muted-foreground">
        New to InvoiceFlow?{" "}
        <AccessLink href="/sign-up" getEmail={getEmail}>
          Sign up free
        </AccessLink>
      </p>
    </form>
  )
}
