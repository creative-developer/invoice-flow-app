"use client"

import { Eye } from "lucide-react"
import { useId, useState, type ComponentProps, type ReactNode } from "react"

import { cn } from "@shared/lib/utils"

type FieldProps = ComponentProps<"input"> & {
  label: string
  // An error takes its place
  hint?: string
  error?: ReactNode
  // The error is about more than this field, such as a wrong email or password: the
  // box is not marked, and the text stands out more
  isErrorShared?: boolean
  // Stands across from the label, such as a link
  aside?: ReactNode
  // Whether a password gets the button that shows it
  canShow?: boolean
}

// A labelled input
export function Field({
  label,
  hint,
  error,
  isErrorShared = false,
  aside,
  canShow = true,
  type,
  className,
  "aria-describedby": describedBy,
  ...props
}: FieldProps) {
  const id = useId()
  const [isShown, setIsShown] = useState(false)
  const hasEye = type === "password" && canShow
  const isMarked = Boolean(error) && !isErrorShared
  const noteId = `${id}-note`

  return (
    <div className={className}>
      <div className="mb-2 flex items-center justify-between">
        <label htmlFor={id} className="type-caption text-muted-foreground">
          {label}
        </label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          type={hasEye && isShown ? "text" : type}
          aria-invalid={Boolean(error)}
          aria-describedby={
            cn((error || hint) && noteId, describedBy) || undefined
          }
          className={cn(
            "block h-11 w-full rounded-[7px] border bg-background px-[11px] pb-0.5 type-body-medium outline-hidden focus-visible:inset-ring-1 disabled:border-input disabled:bg-muted disabled:text-disabled-foreground",
            // iOS zooms the page into a field with text smaller than this
            "supports-[-webkit-touch-callout:none]:text-base",
            isMarked
              ? "border-destructive inset-ring-destructive"
              : "border-input inset-ring-ring focus-visible:border-ring",
            hasEye && "pr-[53px]"
          )}
          {...props}
        />
        {hasEye && (
          <button
            type="button"
            aria-label={isShown ? "Hide password" : "Show password"}
            onClick={() => setIsShown(!isShown)}
            className="absolute inset-y-0 right-0 grid w-[54px] cursor-pointer place-items-center rounded-[7px] text-muted-foreground outline-ring focus-visible:outline-2"
          >
            <Eye size={18} aria-hidden />
          </button>
        )}
      </div>
      <div
        className={cn(
          "flex",
          // With a hint the note keeps its room, so that an error moves nothing
          hint && "min-h-8 flex-col",
          // Under an error of two lines or more the design leaves 4px more. The empty
          // box stands beside a short error, and wraps under one that fills the line
          error &&
            !hint &&
            !isErrorShared &&
            "flex-wrap after:h-1 after:content-['']"
        )}
      >
        {error ? (
          <p
            id={noteId}
            role="alert"
            className={cn(
              "min-w-0 break-words",
              isErrorShared
                ? "mt-2 type-compact-alert text-destructive"
                : "mt-1.5 type-compact text-danger-text",
              !isErrorShared && (hint ? "-mb-1.5" : "mb-0.5")
            )}
          >
            {error}
          </p>
        ) : (
          hint && (
            <p
              id={noteId}
              className="mt-3 type-compact-hint text-muted-foreground"
            >
              {hint}
            </p>
          )
        )}
      </div>
    </div>
  )
}
