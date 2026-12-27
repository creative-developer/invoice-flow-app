import type { ReactNode } from "react"

import { SignedInOnly } from "@features/auth"
import { AccessLayout } from "@widgets/access-layout"

export default function ConfirmEmailLayout({
  children,
}: {
  children: ReactNode
}) {
  return (
    <AccessLayout>
      <SignedInOnly signInReason="confirmation_link">{children}</SignedInOnly>
    </AccessLayout>
  )
}
