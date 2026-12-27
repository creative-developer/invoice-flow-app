import type { ReactNode } from "react"

import { SignedInOnly } from "@features/auth"
import { Logo } from "@shared/ui/logo"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return (
    <main className="min-h-svh px-6 pt-6 pb-28 sm:px-13 sm:pt-10">
      <Logo className="h-[31px] w-auto" />
      <div className="mt-12 max-w-110">
        <SignedInOnly>{children}</SignedInOnly>
      </div>
    </main>
  )
}
