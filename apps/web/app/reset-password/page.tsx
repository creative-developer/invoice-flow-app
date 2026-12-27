import type { Metadata } from "next"

import { ResetPasswordScreen } from "@screens/reset-password"

export const metadata: Metadata = { title: "Set a new password" }

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/reset-password">) {
  const { token } = await searchParams
  // Given twice, it is not an address that we have sent
  return (
    <ResetPasswordScreen
      token={typeof token === "string" ? token : undefined}
    />
  )
}
