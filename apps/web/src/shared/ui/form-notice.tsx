import { CircleAlert, CircleCheck, Info } from "lucide-react"
import type { ReactNode } from "react"

import { cn } from "@shared/lib/utils"

const looks = {
  error: {
    className: "bg-danger-surface text-danger-text",
    iconClassName: "text-destructive",
    Icon: CircleAlert,
  },
  success: {
    className: "bg-success-surface text-success",
    iconClassName: "text-success",
    Icon: CircleCheck,
  },
  info: {
    className: "bg-info-surface text-info",
    iconClassName: "text-info",
    Icon: Info,
  },
}

type FormNoticeProps = {
  tone?: keyof typeof looks
  // Lets something else be described by it
  id?: string
  children: ReactNode
}

// A message about the whole form, above its fields
export function FormNotice({ tone = "error", id, children }: FormNoticeProps) {
  const { className, iconClassName, Icon } = looks[tone]
  return (
    <div
      id={id}
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex gap-2.5 rounded-[9px] px-4 py-3.5 type-body",
        className
      )}
    >
      <Icon size={18} className={cn("shrink-0", iconClassName)} aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
