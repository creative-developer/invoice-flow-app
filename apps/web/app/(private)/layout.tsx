import type { ReactNode } from "react"

import { ConfirmEmailReminder, SignedInOnly } from "@features/auth"
import { Logo } from "@shared/ui/logo"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col px-5 pt-8 pb-6 sm:px-13 sm:pt-[41px]">
      <Logo className="h-[31px] w-auto self-start" />
      <div className="mt-[45px] flex grow flex-col *:max-w-110">
        <SignedInOnly>
          <div className="pb-6">{children}</div>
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
