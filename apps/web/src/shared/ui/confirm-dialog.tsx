import { AlertDialog } from "@base-ui/react/alert-dialog"
import type { ReactElement, ReactNode } from "react"

type ConfirmDialogProps = {
  // The button that opens the dialog, and gets the focus back
  trigger: ReactElement
  isOpen: boolean
  onOpenChange: (isOpen: boolean) => void
  title: string
  description: string
  notice?: ReactNode
  // The buttons
  children: ReactNode
}

// Asks before an action. A press outside does not close it
export function ConfirmDialog({
  trigger,
  isOpen,
  onOpenChange,
  title,
  description,
  notice,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialog.Trigger render={trigger} />
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-backdrop/35" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-32px)] w-[calc(100vw-32px)] max-w-md -translate-1/2 overflow-y-auto rounded-2xl bg-background p-6 shadow-xl outline-none">
          <AlertDialog.Title className="text-xl font-semibold tracking-tight">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">
            {description}
          </AlertDialog.Description>
          {notice && <div className="mt-4">{notice}</div>}
          <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            {children}
          </div>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
