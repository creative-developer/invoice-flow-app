import type { LucideIcon } from "lucide-react"
import type { ReactNode, Ref } from "react"

import { cn } from "@shared/lib/utils"

import { CloseButton } from "./close-button"

type ToastProps = {
  // Its name for a screen reader, whatever it says at the moment
  label: string
  Icon: LucideIcon
  iconClassName?: string
  onClose: () => void
  // Can take the focus when a button inside it goes away
  ref?: Ref<HTMLElement>
  // `ToastMessage`, and what the person can do
  children: ReactNode
}

// A quiet message over the page, placed by its layout. It has no timer
export const Toast = ({
  label,
  Icon,
  iconClassName = "text-primary",
  onClose,
  ref,
  children,
}: ToastProps) => (
  <section
    ref={ref}
    tabIndex={-1}
    aria-label={label}
    className="flex items-start gap-3 rounded-xl border bg-popover p-[15px] text-popover-foreground shadow-toast outline-none"
  >
    <Icon size={20} className={cn("shrink-0", iconClassName)} aria-hidden />
    <div className="min-w-0 flex-1">{children}</div>
    <CloseButton className="-m-[7px]" onClick={onClose} />
  </section>
)

type ToastMessageProps = { title: string; text: string }

export const ToastMessage = ({ title, text }: ToastMessageProps) => (
  <>
    <h2 className="type-body-strong">{title}</h2>{" "}
    <p className="mt-[5px] type-body wrap-anywhere text-muted-foreground">
      {text}
    </p>
  </>
)
