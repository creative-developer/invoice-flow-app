import type { z } from "zod"

import { SignInForm as signInRequest } from "@shared/api/generated/model"

import { emailSchema } from "./email-schema"

export const signInSchema = signInRequest.extend({
  email: emailSchema,
  // The API counts an empty password as a wrong one, and ten block the email
  password: signInRequest.shape.password.min(1),
})

// What to do about a field, whether the form or the API found it invalid
export const signInFieldTexts: Record<
  Exclude<keyof z.input<typeof signInSchema>, "remember_me">,
  string
> = {
  email: "Enter a valid email address.",
  password: "Enter your password.",
}
