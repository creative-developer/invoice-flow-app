import type { Metadata } from "next"

import { SignInScreen } from "@screens/sign-in"

export const metadata: Metadata = { title: "Sign in" }

export default function SignInPage() {
  return <SignInScreen />
}
