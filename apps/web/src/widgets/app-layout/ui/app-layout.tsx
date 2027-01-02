import type { ReactNode } from "react"

import { ConfirmEmailReminder, SignedInOnly } from "@features/auth"
import { Logo } from "@shared/ui/logo"

// The frame of the pages of a signed-in person
export function AppLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col px-5 pt-8 pb-6 sm:px-13 sm:pt-[41px]">
      <Logo className="h-[31px] w-auto self-start" />
      <div className="mt-[45px] flex grow flex-col *:max-w-110">
        <SignedInOnly>
          {/* The margin: what the keyboard reaches is scrolled out from under the toast */}
          <div className="pb-6 **:scroll-mb-60">{children}</div>
          {/* In the corner of the window. It takes room at the end of the page, so that
              everything can be scrolled out from under it */}
          <div className="sticky bottom-6 z-30 -mx-1 mt-auto sm:-mr-7 sm:ml-auto sm:w-95">
            <ConfirmEmailReminder />
          </div>
        </SignedInOnly>
      </div>
    </main>
  )
}
