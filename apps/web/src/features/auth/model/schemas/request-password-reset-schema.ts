import type { z } from "zod"

import { RequestPasswordResetForm as requestPasswordResetRequest } from "@shared/api/generated/model"

export const requestPasswordResetSchema = requestPasswordResetRequest

// What to do about a field, whether the form or the API found it invalid
export const requestPasswordResetFieldTexts: Record<
  keyof z.input<typeof requestPasswordResetSchema>,
  string
> = {
  email: "Enter a valid email address.",
}
