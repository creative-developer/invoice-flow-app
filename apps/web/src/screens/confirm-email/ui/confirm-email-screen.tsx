import { ConfirmEmail } from "@features/auth"

export function ConfirmEmailScreen({ token }: { token: string }) {
  return <ConfirmEmail token={token} />
}
