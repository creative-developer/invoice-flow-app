"use client"

import { useState } from "react"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { getCarriedEmail } from "../../model/helpers/carried-email"
import { useResetPasswordForm } from "../../model/hooks/use-reset-password-form"
import { resetPasswordFieldTexts } from "../../model/schemas/reset-password-schema"
import { AccessLink } from "../access-link"
import { Outcome } from "../outcome"
import { RequestPasswordReset } from "../request-password-reset/request-password-reset"

type ResetPasswordProps = {
  // From the address of the emailed link
  token: string | undefined
}

// The form, or what to do when the link is dead. With the headings, because they
// change
export function ResetPassword({ token }: ResetPasswordProps) {
  const { form, handleSubmit, isPending, isLinkDead } =
    useResetPasswordForm(token)
  const [isRequesting, setIsRequesting] = useState(false)
  const { errors } = form.formState

  // Here, not on its own page: that one is closed to a signed-in person, and this
  // link works for them too
  if (isRequesting) return <RequestPasswordReset />

  if (isLinkDead) {
    return (
      <Outcome
        key="dead"
        title="This link no longer works"
        text="This link has expired or has already been used."
      >
        <Button
          size="lg"
          className="w-full"
          onClick={() => setIsRequesting(true)}
        >
          Request a new link
        </Button>
        <p className="pt-2 text-center text-sm font-medium text-muted-foreground">
          <AccessLink href="/sign-in" getEmail={getCarriedEmail}>
            Back to sign in
          </AccessLink>
        </p>
      </Outcome>
    )
  }

  return (
    <Outcome
      key="form"
      title="Set a new password"
      text="You will be signed out on all devices."
    >
      <form noValidate onSubmit={handleSubmit} className="space-y-5">
        {errors.root?.api && <FormNotice>{errors.root.api.message}</FormNotice>}
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          hint={resetPasswordFieldTexts.new_password}
          error={errors.new_password?.message}
          {...form.register("new_password")}
        />
        <Button
          type="submit"
          size="lg"
          className="w-full"
          disabled={isPending}
          focusableWhenDisabled
        >
          Save password
        </Button>
      </form>
    </Outcome>
  )
}
