import { getErrorMessage } from "@shared/api/error-messages"
import { Button } from "@shared/ui/button"
import { FormNotice } from "@shared/ui/form-notice"
import { Skeleton } from "@shared/ui/skeleton"

type SessionCheckProps = {
  // null while we wait
  error: Error | null
  onRetry: () => void
}

// Shown until we know whether the person is signed in
export function SessionCheck({ error, onRetry }: SessionCheckProps) {
  const message = error && getErrorMessage(error)
  if (!message) {
    return (
      <div role="status" className="space-y-5">
        <span className="sr-only">Loading</span>
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="h-11" />
        <Skeleton className="h-11" />
      </div>
    )
  }
  return (
    <div className="space-y-5">
      <FormNotice>{message}</FormNotice>
      <Button size="lg" className="w-full" onClick={onRetry}>
        Try again
      </Button>
    </div>
  )
}
