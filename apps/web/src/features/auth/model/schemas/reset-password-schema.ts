import type { z } from "zod"

import { ResetPasswordForm as resetPasswordRequest } from "@shared/api/generated/model"

// The token comes from the address, not from the person
export const resetPasswordSchema = resetPasswordRequest
  .omit({ token: true })
  .extend({
    // The API checks the rest: the longest length and the common passwords
    new_password: resetPasswordRequest.shape.new_password.min(8),
  })

// What to do about a field, whether the form or the API found it invalid
export const resetPasswordFieldTexts: Record<
  keyof z.input<typeof resetPasswordSchema>,
  string
> = {
  new_password: "Use at least 8 characters.",
}
