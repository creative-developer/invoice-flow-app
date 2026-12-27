import { AlertDialog } from "@base-ui/react/alert-dialog"
import type { ReactElement, ReactNode } from "react"

import { CloseButton } from "./close-button"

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
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-backdrop" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 max-h-[calc(100svh-32px)] w-[calc(100vw-32px)] max-w-[526px] -translate-1/2 overflow-y-auto rounded-2xl bg-background px-5 pt-6 pb-8 shadow-dialog outline-none sm:px-8">
          <AlertDialog.Title className="pt-0.5 pr-6 type-h3">
            {title}
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-[22px] type-body text-muted-foreground">
            {description}
          </AlertDialog.Description>
          {notice && <div className="mt-5 -mb-1">{notice}</div>}
          <div className="mt-8 flex flex-wrap justify-end gap-3">
            {children}
          </div>
          {/* The last, so that the dialog opens with the focus on its first button */}
          <AlertDialog.Close
            render={
              <CloseButton className="absolute top-6 right-[13px] sm:right-[25px]" />
            }
          />
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
