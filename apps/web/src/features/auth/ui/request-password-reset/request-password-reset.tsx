"use client"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { useRequestPasswordResetForm } from "../../model/hooks/use-request-password-reset-form"
import { AccessLink, textLinkLook } from "../access-link"
import { Outcome } from "../outcome"

// The form and "Check your email" after it. With the headings, because they change
export function RequestPasswordReset() {
  const { form, handleSubmit, isPending, sentTo, tryAgain } =
    useRequestPasswordResetForm()
  const { errors } = form.formState
  const getEmail = () => form.getValues("email")

  if (sentTo !== null) {
    return (
      <Outcome
        key="sent"
        title="Check your email"
        text={
          <>
            If <b className="font-semibold text-foreground">{sentTo}</b> has an
            account, we sent a link. It works for 1 hour.
          </>
        }
      >
        <AccessLink
          href="/sign-in"
          getEmail={getEmail}
          look="button"
          className="w-full"
        >
          Back to sign in
        </AccessLink>
        <p className="pt-2 text-center text-sm font-medium text-muted-foreground">
          Nothing arrived? Check your spam folder or{" "}
          <button type="button" className={textLinkLook} onClick={tryAgain}>
            try again
          </button>
          .
        </p>
      </Outcome>
    )
  }

  return (
    <Outcome
      key="form"
      title="Reset password"
      text="Enter your email to receive a reset link."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        {errors.root?.api && <FormNotice>{errors.root.api.message}</FormNotice>}
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register("email")}
        />
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={isPending}
          focusableWhenDisabled
        >
          Send reset link
        </Button>
        <p className="pt-2 text-center text-sm font-medium text-muted-foreground">
          <AccessLink href="/sign-in" getEmail={getEmail}>
            Back to sign in
          </AccessLink>
        </p>
      </form>
    </Outcome>
  )
}
