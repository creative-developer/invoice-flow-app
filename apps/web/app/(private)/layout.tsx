import type { ReactNode } from "react"

import { ConfirmEmailReminder, SignedInOnly } from "@features/auth"
import { Logo } from "@shared/ui/logo"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col px-6 pt-6 pb-4 sm:px-13 sm:pt-10 sm:pb-6">
      <Logo className="h-[31px] w-auto self-start" />
      <div className="mt-12 flex grow flex-col *:max-w-110">
        <SignedInOnly>
          <div className="pb-6">{children}</div>
          {/* In the corner of the window. It takes room at the end of the page, so that
              everything can be scrolled out from under it */}
          <div className="sticky bottom-4 z-30 -mx-2 mt-auto sm:bottom-6 sm:-mr-7 sm:ml-auto sm:w-90">
            <ConfirmEmailReminder />
          </div>
        </SignedInOnly>
      </div>
    </main>
  )
}
