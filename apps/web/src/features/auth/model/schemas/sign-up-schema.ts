import { z } from "zod"

import { SignUpForm as signUpRequest } from "@shared/api/generated/model"

export const signUpSchema = signUpRequest.extend({
  // Trimmed first: the API counts a name of only spaces as empty
  name: z.string().trim().pipe(signUpRequest.shape.name),
  // The API checks the rest: the longest length and the common passwords
  password: signUpRequest.shape.password.min(8),
})

// What to do about a field, whether the form or the API found it invalid
export const signUpFieldTexts: Record<
  keyof z.input<typeof signUpSchema>,
  string
> = {
  name: "Enter your name.",
  email: "Enter a valid email address.",
  password: "Use at least 8 characters.",
}
