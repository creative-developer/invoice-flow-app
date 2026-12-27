"use client"

import { Eye, EyeOff } from "lucide-react"
import { useId, useState, type ComponentProps, type ReactNode } from "react"

import { cn } from "@shared/lib/utils"

type FieldProps = ComponentProps<"input"> & {
  label: string
  // Stays beside an error, unless the error says the same
  hint?: string
  error?: ReactNode
  // Stands across from the label, such as a link
  aside?: ReactNode
}

// A labelled input. A password gets a button that shows it
export function Field({
  label,
  hint,
  error,
  aside,
  type,
  ...props
}: FieldProps) {
  const id = useId()
  const [isShown, setIsShown] = useState(false)
  const isPassword = type === "password"
  const shownHint = hint === error ? undefined : hint
  const describedBy = [error && `${id}-error`, shownHint && `${id}-hint`]
    .filter(Boolean)
    .join(" ")

  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-muted-foreground">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          type={isPassword && isShown ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy || undefined}
          // 16px on a phone: iOS zooms the page into a field with smaller text
          className={cn(
            "h-11 w-full rounded-lg border border-input bg-background px-3 text-base font-medium outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive sm:text-sm",
            isPassword && "pr-12"
          )}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            aria-label={isShown ? "Hide password" : "Show password"}
            onClick={() => setIsShown(!isShown)}
            className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center rounded-lg text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {isShown ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-2 text-[13px] leading-5 break-words text-destructive"
        >
          {error}
        </p>
      )}
      {shownHint && (
        <p
          id={`${id}-hint`}
          className="mt-2 text-[13px] leading-5 text-muted-foreground"
        >
          {shownHint}
        </p>
      )}
    </div>
  )
}
