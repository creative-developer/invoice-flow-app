import type { Metadata } from "next"

import { SignUpScreen } from "@screens/sign-up"

export const metadata: Metadata = { title: "Sign up" }

export default function SignUpPage() {
  return <SignUpScreen />
}
