import { CircleAlert, CircleCheck, Info } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@shared/lib/utils"

const looks = {
  error: {
    className: "bg-notice-error text-notice-error-foreground",
    Icon: CircleAlert,
  },
  success: {
    className: "bg-notice-success text-notice-success-foreground",
    Icon: CircleCheck,
  },
  info: {
    className: "bg-notice-info text-notice-info-foreground",
    Icon: Info,
  },
}

type FormNoticeProps = { tone?: keyof typeof looks; children: ReactNode }

// A message about the whole form, above its fields
export function FormNotice({ tone = "error", children }: FormNoticeProps) {
  const { className, Icon } = looks[tone]
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-3 rounded-lg px-4 py-3 text-sm leading-5",
        className
      )}
    >
      <Icon size={18} className="mt-px shrink-0" aria-hidden />
      <div>{children}</div>
    </div>
  )
}
