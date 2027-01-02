import type { ReactNode } from "react"

import { AccessLayout } from "@widgets/access-layout"

// Open to everyone: a signed-in person can use the emailed link too
export default function ResetPasswordLayout({
  children,
}: {
  children: ReactNode
}) {
  return <AccessLayout>{children}</AccessLayout>
}
