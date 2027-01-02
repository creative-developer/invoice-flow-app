import { z } from "zod"

import {
  signUpFormNameMax,
  SignUpForm as signUpRequest,
} from "@shared/api/generated/model"

import { emailSchema } from "./email-schema"

const NAME_TOO_LONG = `Use at most ${signUpFormNameMax} characters.`

export const signUpSchema = signUpRequest.extend({
  // The API counts a name of only spaces as empty, and refuses control characters. A
  // pasted name can hold a tab, which nobody sees in the field
  name: z
    .string()
    .transform((name) => name.replace(/\p{Cc}+/gu, " ").trim())
    .pipe(z.string().max(signUpFormNameMax, NAME_TOO_LONG))
    .pipe(signUpRequest.shape.name),
  email: emailSchema,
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
