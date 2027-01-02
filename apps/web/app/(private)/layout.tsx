import type { ReactNode } from "react"

import { AppLayout } from "@widgets/app-layout"

export default function PrivateLayout({ children }: { children: ReactNode }) {
  return <AppLayout>{children}</AppLayout>
}
