import { cn } from "@shared/lib/utils"

export const Skeleton = ({ className }: { className?: string }) => (
  <div className={cn("rounded-[5px] bg-muted", className)} />
)
