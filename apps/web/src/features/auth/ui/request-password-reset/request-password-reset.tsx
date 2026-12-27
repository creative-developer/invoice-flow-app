"use client"

import { useId } from "react"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { useRequestPasswordResetForm } from "../../model/hooks/use-request-password-reset-form"
import { AccessLink, inlineLinkLook } from "../access-link"
import { AccessForm, FormPageState } from "../form-page"

// The form and "Check your email" after it
export function RequestPasswordReset() {
  const { form, handleSubmit, isPending, sentTo, tryAgain } =
    useRequestPasswordResetForm()
  const textId = useId()
  const { errors } = form.formState
  const getEmail = () => form.getValues("email")

  if (sentTo !== null) {
    return (
      <FormPageState
        key="sent"
        place="resetSent"
        title="Check your email"
        textId={textId}
        text={
          <>
            If {sentTo} has an account, we sent a link.{" "}
            <br className="max-sm:hidden" />
            It works for 1 hour.
          </>
        }
      >
        {/* On a phone always as high as two lines, as in the design */}
        <div className="mt-3 flex min-h-11 items-center sm:min-h-6">
          <p className="type-body text-muted-foreground">
            Nothing arrived? Check your spam folder or{" "}
            <button type="button" className={inlineLinkLook} onClick={tryAgain}>
              try again
            </button>
            .
          </p>
        </div>
        <AccessLink
          href="/sign-in"
          getEmail={getEmail}
          look="button"
          className="mt-7"
        >
          Back to sign in
        </AccessLink>
      </FormPageState>
    )
  }

  return (
    <FormPageState
      key="form"
      place="reset"
      title="Reset password"
      textId={textId}
      text="Enter your email to receive a reset link."
    >
      <AccessForm
        onSubmit={handleSubmit}
        notice={
          errors.root?.api && <FormNotice>{errors.root.api.message}</FormNotice>
        }
      >
        <Field
          label="Email address"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register("email")}
        />
        <Button
          type="submit"
          size="touch"
          className="mt-6 w-full"
          isLoading={isPending}
        >
          Send reset link
        </Button>
        <AccessLink
          href="/sign-in"
          getEmail={getEmail}
          look="quietButton"
          className="mt-3"
        >
          Back to sign in
        </AccessLink>
      </AccessForm>
    </FormPageState>
  )
}
