import { SESSION_ENDED } from "@shared/api/error-messages"
import { FormNotice } from "@shared/ui/form-notice"

import type { SignInRecord } from "../../model/helpers/sign-in-record"

type Notice = { tone: "info" | "success"; text: string }

const notices: Record<SignInRecord["reason"], Notice> = {
  session_ended: { tone: "info", text: SESSION_ENDED },
  confirmation_link: { tone: "info", text: "Sign in to confirm your email." },
  password_reset: {
    tone: "success",
    text: "Password changed. Sign in with your new password.",
  },
}

type SignInNoticeProps = { id: string; reason: SignInRecord["reason"] }

// Why the person is on the sign-in page
export function SignInNotice({ id, reason }: SignInNoticeProps) {
  const { tone, text } = notices[reason]
  return (
    <FormNotice id={id} tone={tone}>
      {text}
    </FormNotice>
  )
}
