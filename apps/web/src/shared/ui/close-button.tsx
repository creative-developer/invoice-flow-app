import { X } from "lucide-react"
import type { ComponentProps } from "react"

import { cn } from "@shared/lib/utils"

// The cross in the corner of a dialog or a toast. It is 7 px larger than the icon on
// every side
export const CloseButton = ({
  className,
  ...props
}: ComponentProps<"button">) => (
  <button
    type="button"
    aria-label="Close"
    className={cn(
      "grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-ring hover:bg-muted focus-visible:outline-2 active:bg-accent",
      className
    )}
    {...props}
  >
    <X size={18} aria-hidden />
  </button>
)
