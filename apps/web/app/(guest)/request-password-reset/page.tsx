import type { Metadata } from "next"

import { RequestPasswordResetScreen } from "@screens/request-password-reset"

export const metadata: Metadata = { title: "Reset password" }

export default function RequestPasswordResetPage() {
  return <RequestPasswordResetScreen />
}
