"use client"

import { Button } from "@shared/ui/button"
import { ConfirmDialog } from "@shared/ui/confirm-dialog"
import { FormNotice } from "@shared/ui/form-notice"

import { useSignOut } from "../../model/hooks/use-sign-out"

export function SignOutButton() {
  const { isAsking, setIsAsking, signOut, isPending, isFailed } = useSignOut()

  return (
    <ConfirmDialog
      trigger={<Button variant="outline">Sign out</Button>}
      isOpen={isAsking}
      onOpenChange={setIsAsking}
      title="Sign out?"
      description="You will need your email and password to sign in again."
      notice={
        isFailed && (
          <FormNotice>Could not sign you out. Please try again.</FormNotice>
        )
      }
    >
      <Button
        variant="outline"
        className="min-w-25"
        disabled={isPending}
        focusableWhenDisabled
        onClick={() => setIsAsking(false)}
      >
        Cancel
      </Button>
      <Button className="min-w-28" isLoading={isPending} onClick={signOut}>
        Sign out
      </Button>
    </ConfirmDialog>
  )
}
