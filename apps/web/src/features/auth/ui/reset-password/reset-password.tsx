"use client"

import { Link2Off } from "lucide-react"
import { useId, useState } from "react"

import { LINK_EXPIRED } from "@shared/api/error-messages"
import { cn } from "@shared/lib/utils"
import { Button } from "@shared/ui/button"
import { Field } from "@shared/ui/field"

import { getCarriedEmail } from "../../model/helpers/carried-email"
import { useResetPasswordForm } from "../../model/hooks/use-reset-password-form"
import { AccessLink } from "../access-link"
import { AccessForm, FormPageState, SubmitButton } from "../form-page"
import { Outcome } from "../outcome"
import { RequestPasswordReset } from "../request-password-reset/request-password-reset"

type ResetPasswordProps = {
  // From the address of the emailed link
  token: string | undefined
}

// The form, or what to do when the link is dead
export function ResetPassword({ token }: ResetPasswordProps) {
  const { form, handleSubmit, isPending, isDone, isLinkDead } =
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
        text={LINK_EXPIRED}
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
      <AccessForm onSubmit={handleSubmit} error={errors.root?.api?.message}>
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
        <SubmitButton className="mt-6" isLoading={isPending}>
          Save password
        </SubmitButton>
        <AccessLink
          href="/sign-in"
          getEmail={getCarriedEmail}
          look="quietButton"
          // Once the password is changed, the page goes there by itself
          className={cn("mt-3", isDone && "invisible")}
        >
          Back to sign in
        </AccessLink>
      </AccessForm>
    </FormPageState>
  )
}
