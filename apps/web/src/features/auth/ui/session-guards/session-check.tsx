import { useState } from "react"

import { getErrorMessage } from "@shared/api/error-messages"
import { cn } from "@shared/lib/utils"
import { Button } from "@shared/ui/button"
import { FormNotice } from "@shared/ui/form-notice"
import { Skeleton } from "@shared/ui/skeleton"

import { pagePlaces } from "../page-places"

type SessionCheckProps = {
  // Inside `AccessLayout` it stands where a status page does
  isAccessScreen: boolean
  // null while we wait
  error: Error | null
  onRetry: () => void
}

// Shown until we know whether the person is signed in
export function SessionCheck({
  isAccessScreen,
  error,
  onRetry,
}: SessionCheckProps) {
  // Kept while the check runs again, so that the pressed button stays, and the focus
  // with it. The number makes a screen reader read out the same message again
  const [last, setLast] = useState({ error, number: 0 })
  if (error && error !== last.error) {
    setLast({ error, number: last.number + 1 })
  }
  const message = last.error && getErrorMessage(last.error)
  const place = isAccessScreen && pagePlaces.status
  if (!message) {
    return (
      <div role="status" className={cn("space-y-3.5", place)}>
        <span className="sr-only">Loading</span>
        <Skeleton className="h-3.5 w-1/2" />
        <Skeleton className="h-[22px] w-2/3" />
        <Skeleton className="h-3.5 w-1/3" />
      </div>
    )
  }
  return (
    <div className={cn("space-y-6", place)}>
      <FormNotice key={last.number}>{message}</FormNotice>
      <Button
        size="touch"
        className="w-full"
        isLoading={!error}
        onClick={onRetry}
      >
        Try again
      </Button>
    </div>
  )
}
