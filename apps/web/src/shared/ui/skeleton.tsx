import { cn } from "@shared/lib/utils"

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-lg bg-accent/60 motion-reduce:animate-none",
        className
      )}
    />
  )
}
