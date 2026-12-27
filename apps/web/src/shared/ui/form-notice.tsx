import { CircleAlert } from "lucide-react"
import type { ReactNode } from "react"

// An error of the whole form, above its fields
export function FormNotice({ children }: { children: ReactNode }) {
  return (
    <div
      role="alert"
      className="flex gap-3 rounded-lg bg-notice-error px-4 py-3 text-sm leading-5 text-notice-error-foreground"
    >
      <CircleAlert size={18} className="mt-px shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  )
}
