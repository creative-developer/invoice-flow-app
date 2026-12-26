"use client"
// PROTOTYPE, throwaway. Variant D: one quiet toast in the corner. It stays until closed,
// comes back on the next page load, and a blocked button brings it back with its reason
import { Toast } from "@base-ui/react/toast"
import { Mail, X } from "lucide-react"
import { useEffect, type ReactNode } from "react"

import { EMAIL } from "./parts"

const ID = "confirm-email"

export function useConfirmToast() {
  const { add, close } = Toast.useToastManager()
  return (reason?: string) => {
    if (reason) close(ID)
    add({ id: reason ? `${ID}-${reason}` : ID, timeout: 0, priority: reason ? "high" : "low", title: reason ? `Confirm your email to ${reason}` : "Confirm your email", description: `We sent a link to ${EMAIL}.` })
  }
}

function List({ isShown, action }: { isShown: boolean; action: ReactNode }) {
  const { toasts, add } = Toast.useToastManager()
  const show = useConfirmToast()
  useEffect(() => {
    if (isShown) show()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isShown, add])
  return toasts.slice(0, 1).map((toast) => (
    <Toast.Root key={toast.id} toast={toast} swipeDirection={["right", "down"]}
      className="w-full translate-x-[var(--toast-swipe-movement-x)] translate-y-[var(--toast-swipe-movement-y)] rounded-xl border bg-white p-4 text-foreground shadow-[0_8px_24px_#132c2820] transition-all duration-300 data-ending-style:opacity-0 data-starting-style:translate-y-4 data-starting-style:opacity-0 motion-reduce:transition-none">
      <Toast.Content className="flex items-start gap-3">
        <Mail size={18} className="mt-px shrink-0 text-primary" />
        <div className="min-w-0 flex-1">
          <Toast.Title className="text-sm leading-5 font-semibold" />
          <Toast.Description className="mt-1 mb-2 text-[13px] leading-5 break-words text-muted-foreground" />
          {action}
        </div>
        <Toast.Close aria-label="Close" className="-mt-1.5 -mr-1.5 grid size-8 shrink-0 cursor-pointer place-items-center rounded-md text-muted-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"><X size={16} /></Toast.Close>
      </Toast.Content>
    </Toast.Root>
  ))
}

export function ConfirmToast({ isShown, action, children }: { isShown: boolean; action: ReactNode; children: ReactNode }) {
  return (
    <Toast.Provider limit={1}>
      {children}
      <Toast.Portal>
        <Toast.Viewport className="fixed right-4 bottom-4 z-30 w-[calc(100vw-32px)] sm:right-6 sm:bottom-6 sm:w-[360px]">
          <List isShown={isShown} action={action} />
        </Toast.Viewport>
      </Toast.Portal>
    </Toast.Provider>
  )
}
