"use client"
// PROTOTYPE, throwaway
import { AlertDialog } from "@base-ui/react/alert-dialog"
import { CircleAlert, CircleCheck, Eye, EyeOff, Info } from "lucide-react"
import { useId, useState, type ComponentProps, type ReactNode } from "react"

export const EMAIL = "anna@forma.example"

type ButtonProps = ComponentProps<"button"> & { kind?: "primary" | "outline" | "danger" }
export function Btn({ kind = "primary", className = "", ...props }: ButtonProps) {
  const look = {
    primary: "bg-primary text-white hover:bg-[#0b4f40]",
    outline: "border border-border bg-white hover:bg-muted",
    danger: "bg-destructive text-white hover:bg-[#982525]",
  }[kind]
  return (
    <button
      type="button"
      className={`inline-flex h-11 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg px-5 text-sm font-semibold outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-default disabled:opacity-60 ${look} ${className}`}
      {...props}
    />
  )
}

export function TextLink({ className = "", ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      className={`cursor-pointer rounded font-semibold text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring ${className}`}
      {...props}
    />
  )
}

type FieldProps = ComponentProps<"input"> & { label: string; error?: ReactNode; hint?: string; aside?: ReactNode }
export function Field({ label, error, hint, aside, type, ...props }: FieldProps) {
  const id = useId()
  const [shown, setShown] = useState(false)
  const isPassword = type === "password"
  return (
    <div>
      <div className="mb-2 flex items-center justify-between text-xs">
        <label htmlFor={id} className="font-medium text-muted-foreground">{label}</label>
        {aside}
      </div>
      <div className="relative">
        <input
          id={id}
          type={isPassword && shown ? "text" : type}
          aria-invalid={!!error}
          aria-describedby={`${id}-note`}
          className="h-11 w-full rounded-lg border border-input bg-white px-3 text-base font-medium outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 aria-invalid:border-destructive read-only:bg-muted sm:text-sm"
          {...props}
        />
        {isPassword && (
          <button type="button" aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}
            className="absolute inset-y-0 right-0 grid w-12 cursor-pointer place-items-center text-muted-foreground">
            {shown ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        )}
      </div>
      <p id={`${id}-note`} className={`text-[13px] leading-5 ${error || hint ? "mt-2" : ""} ${error ? "text-destructive" : "text-muted-foreground"}`}>
        {error || hint}
      </p>
    </div>
  )
}

export function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: ReactNode }) {
  const [look, Icon] = {
    error: ["bg-[#fdebe9] text-[#7d2122]", CircleAlert] as const,
    success: ["bg-[#e3f5eb] text-[#0b4f40]", CircleCheck] as const,
    info: ["bg-[#e8f0ff] text-[#21477f]", Info] as const,
  }[tone]
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex gap-3 rounded-lg px-4 py-3 text-sm leading-5 ${look}`}>
      <Icon size={18} className="mt-px shrink-0" />
      <div>{children}</div>
    </div>
  )
}

export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  return (
    <AlertDialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-[#102821]/35" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[calc(100vw-32px)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl bg-white p-6 text-foreground shadow-xl outline-none">
          <AlertDialog.Title className="text-xl font-semibold tracking-tight">{title}</AlertDialog.Title>
          <div className="mt-2 text-sm leading-6 text-muted-foreground">{children}</div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}

export const Actions = ({ children }: { children: ReactNode }) => (
  <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">{children}</div>
)
