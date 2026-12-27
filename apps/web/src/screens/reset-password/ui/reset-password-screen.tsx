import { ResetPassword } from "@features/auth"

export const ResetPasswordScreen = ({
  token,
}: {
  token: string | undefined
}) => <ResetPassword token={token} />
