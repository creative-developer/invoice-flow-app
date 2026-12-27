"use client"

import { useState } from "react"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"
import { PageHeading } from "@shared/ui/page-heading"

import { useRequestPasswordResetForm } from "../../model/hooks/use-request-password-reset-form"
import { AccessLink, textLinkLook } from "../access-link"

type RequestPasswordResetProps = {
  // It has taken the place of another screen without a page load
  isReplacement?: boolean
}

// The form and "Check your email" after it. With the headings, because they change
export function RequestPasswordReset({
  isReplacement = false,
}: RequestPasswordResetProps) {
  const { form, handleSubmit, isPending, sentTo, tryAgain } =
    useRequestPasswordResetForm()
  const [hasReturned, setHasReturned] = useState(false)
  const { errors } = form.formState
  const getEmail = () => form.getValues("email")

  if (sentTo !== null) {
    return (
      <>
        <PageHeading key="sent" title="Check your email" isFocused>
          If <b className="font-semibold text-foreground">{sentTo}</b> has an
          account, we sent a link. It works for 1 hour.
        </PageHeading>
        <div className="space-y-5">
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
            <button
              type="button"
              className={textLinkLook}
              onClick={() => {
                setHasReturned(true)
                tryAgain()
              }}
            >
              try again
            </button>
            .
          </p>
        </div>
      </>
    )
  }

  return (
    <>
      <PageHeading
        key="form"
        title="Reset password"
        isFocused={isReplacement || hasReturned}
      >
        Enter your email to receive a reset link.
      </PageHeading>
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
    </>
  )
}
