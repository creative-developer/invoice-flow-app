import { X, type LucideIcon } from "lucide-react"
import { useId, type ReactNode } from "react"

type ToastProps = {
  Icon: LucideIcon
  title: string
  text: ReactNode
  onClose: () => void
  // What the person can do, and what came of it
  children: ReactNode
}

// A quiet message over the page, placed by its layout. It has no timer
export function Toast({ Icon, title, text, onClose, children }: ToastProps) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex items-start gap-3 rounded-xl border bg-background p-4 shadow-[0_8px_24px] shadow-foreground/12"
    >
      <Icon size={18} className="mt-px shrink-0 text-primary" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id={titleId} className="text-sm leading-5 font-semibold">
          {title}
        </h2>
        <p className="mt-1 mb-2 text-[13px] leading-5 wrap-anywhere text-muted-foreground">
          {text}
        </p>
        {children}
      </div>
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="-mt-1.5 -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
      >
        <X size={16} aria-hidden />
      </button>
    </section>
  )
}
