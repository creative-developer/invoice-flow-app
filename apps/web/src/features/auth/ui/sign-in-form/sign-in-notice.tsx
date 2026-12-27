import { FormNotice } from "@shared/ui/form-notice"

import type { SignInRecord } from "../../model/helpers/sign-in-record"

type Notice = { tone: "info" | "success"; text: string }

const notices: Record<SignInRecord["reason"], Notice> = {
  session_ended: {
    tone: "info",
    text: "Your session has ended. Please sign in again.",
  },
  confirmation_link: { tone: "info", text: "Sign in to confirm your email." },
  password_reset: {
    tone: "success",
    text: "Password changed. Sign in with your new password.",
  },
}

// Why the person is on the sign-in page
export function SignInNotice({ reason }: { reason: SignInRecord["reason"] }) {
  const { tone, text } = notices[reason]
  return <FormNotice tone={tone}>{text}</FormNotice>
}
