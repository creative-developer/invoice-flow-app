import type { Metadata } from "next"

import { ConfirmEmailScreen } from "@screens/confirm-email"

export const metadata: Metadata = { title: "Confirm your email" }

export default async function ConfirmEmailPage({
  searchParams,
}: PageProps<"/confirm-email">) {
  const { token } = await searchParams
  // Without one token the link is dead
  return <ConfirmEmailScreen token={typeof token === "string" ? token : ""} />
}
