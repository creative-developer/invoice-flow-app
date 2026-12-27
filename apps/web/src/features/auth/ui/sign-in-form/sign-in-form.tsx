"use client"

import { useState } from "react"

import { cn } from "@shared/lib/utils"
import { Button } from "@shared/ui/button"
import { CheckboxRow } from "@shared/ui/checkbox-row"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { getSignInRecord } from "../../model/helpers/sign-in-record"
import { useSignInForm } from "../../model/hooks/use-sign-in-form"
import { AccessLink, OtherPageLink } from "../access-link"
import { AccessForm, FormPage } from "../form-page"
import { withLinks } from "../with-links"
import { SignInNotice } from "./sign-in-notice"

export function SignInForm() {
  const { form, handleSubmit, isPending } = useSignInForm()
  const { errors } = form.formState
  // Kept, because the record is cleared before the next page has loaded
  const [reason] = useState(() => getSignInRecord()?.reason)
  const isRefused = errors.password?.type === "wrong_email_or_password"
  const getEmail = () => form.getValues("email")

  return (
    <FormPage place="signIn" title="Sign in" text="Continue to your workspace.">
      <AccessForm
        onSubmit={handleSubmit}
        // This error makes the page 24 px longer, and nothing above it moves
        className={cn(isRefused && "-mb-6")}
        notice={
          errors.root?.api ? (
            <FormNotice>
              {withLinks(errors.root.api.message, getEmail)}
            </FormNotice>
          ) : (
            reason && <SignInNotice reason={reason} />
          )
        }
      >
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register("email")}
        />
        <Field
          className="mt-5"
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          isErrorShared={isRefused}
          aside={
            <AccessLink
              href="/request-password-reset"
              getEmail={getEmail}
              className="type-compact-strong"
            >
              Forgot password?
            </AccessLink>
          }
          {...form.register("password")}
        />
        <div className="mt-3">
          <CheckboxRow
            label="Remember me for 30 days"
            {...form.register("remember_me")}
          />
        </div>
        <Button
          type="submit"
          size="touch"
          className={cn("w-full", isRefused ? "mt-5" : "mt-6")}
          isLoading={isPending}
        >
          Sign in
        </Button>
        <OtherPageLink href="/sign-up" getEmail={getEmail}>
          {"New to InvoiceFlow?  Sign up free"}
        </OtherPageLink>
      </AccessForm>
    </FormPage>
  )
}
