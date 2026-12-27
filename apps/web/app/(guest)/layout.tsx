import type { ReactNode } from "react"

import { GuestsOnly } from "@features/auth"
import { AccessLayout } from "@widgets/access-layout"

export default function GuestLayout({ children }: { children: ReactNode }) {
  return (
    <AccessLayout>
      <GuestsOnly>{children}</GuestsOnly>
    </AccessLayout>
  )
}
