"use client"

import { Link2Off } from "lucide-react"
import { useId, useState } from "react"

import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"
import { FormNotice } from "@shared/ui/form-notice"

import { getCarriedEmail } from "../../model/helpers/carried-email"
import { useResetPasswordForm } from "../../model/hooks/use-reset-password-form"
import { AccessLink } from "../access-link"
import { AccessForm, FormPageState } from "../form-page"
import { Outcome } from "../outcome"
import { RequestPasswordReset } from "../request-password-reset/request-password-reset"

type ResetPasswordProps = {
  // From the address of the emailed link
  token: string | undefined
}

// The form, or what to do when the link is dead
export function ResetPassword({ token }: ResetPasswordProps) {
  const { form, handleSubmit, isPending, isLinkDead } =
    useResetPasswordForm(token)
  const [isRequesting, setIsRequesting] = useState(false)
  const textId = useId()
  const { errors } = form.formState

  // Here, not on its own page: that one is closed to a signed-in person, and this
  // link works for them too
  if (isRequesting) return <RequestPasswordReset />

  if (isLinkDead) {
    return (
      <Outcome
        key="dead"
        Icon={Link2Off}
        tone="error"
        title="This link no longer works"
        text="This link has expired or has already been used."
      >
        <Button
          size="touch"
          className="w-full"
          onClick={() => setIsRequesting(true)}
        >
          Request a new link
        </Button>
      </Outcome>
    )
  }

  return (
    <FormPageState
      key="form"
      place="reset"
      title="Set a new password"
      textId={textId}
      text={
        <>
          Choose a password with at least 8 characters. <br />
          You will be signed out on all devices.
        </>
      }
    >
      <AccessForm
        onSubmit={handleSubmit}
        notice={
          errors.root?.api && <FormNotice>{errors.root.api.message}</FormNotice>
        }
      >
        <Field
          label="New password"
          type="password"
          canShow={false}
          autoComplete="new-password"
          // It gives the rule for the password
          aria-describedby={textId}
          error={errors.new_password?.message}
          {...form.register("new_password")}
        />
        <Button
          type="submit"
          size="touch"
          className="mt-6 w-full"
          isLoading={isPending}
        >
          Save password
        </Button>
        <AccessLink
          href="/sign-in"
          getEmail={getCarriedEmail}
          look="quietButton"
          className="mt-3"
        >
          Back to sign in
        </AccessLink>
      </AccessForm>
    </FormPageState>
  )
}
