import type { LucideIcon } from "lucide-react"

import { cn } from "@shared/lib/utils"

const tones = {
  success: "bg-success-surface text-success",
  error: "bg-danger-surface text-destructive",
  info: "bg-info-surface text-info",
}

type StatusIconProps = {
  Icon: LucideIcon
  tone: keyof typeof tones
  // For an icon that shows work in progress
  isSpinning?: boolean
}

// The circle above the title of a page that tells what came of something
export const StatusIcon = ({ Icon, tone, isSpinning }: StatusIconProps) => (
  <div
    className={cn("grid size-12 place-items-center rounded-full", tones[tone])}
  >
    <Icon
      size={24}
      className={cn(isSpinning && "animate-spin motion-reduce:animate-none")}
      aria-hidden
    />
  </div>
)
