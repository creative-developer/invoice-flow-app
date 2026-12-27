import type { FieldValues, Path, UseFormReturn } from "react-hook-form"

import { getErrorMessage, type ErrorMessages } from "@shared/api/error-messages"
import type { ErrorCode } from "@shared/api/generated/model"
import { ApiError } from "@shared/api/http-client"

type FormErrorOptions<Values extends FieldValues> = {
  // The text under each field that `invalid_request` names. A field without one
  // cannot be wrong, such as a checkbox
  fieldTexts: Partial<Record<keyof Values, string>>
  // The other codes that belong to a field
  fieldByCode?: Partial<Record<ErrorCode, Path<Values>>>
  // Texts of this form in place of the general ones
  messages?: Partial<ErrorMessages>
}

// The codes that refuse a new password, for the field where it is typed
export const getPasswordErrorFields = <Field extends string>(field: Field) => ({
  password_too_common: field,
  password_too_long: field,
  password_too_short: field,
})

// Puts an API error under its field, or above the form if it belongs to none
export function showFormError<Values extends FieldValues>(
  form: UseFormReturn<Values>,
  error: Error,
  { fieldTexts, fieldByCode = {}, messages }: FormErrorOptions<Values>
) {
  const body = error instanceof ApiError ? error.body : null

  // In the order of the form, so that the first one gets the focus
  const invalid = Object.keys(fieldTexts).filter((name) =>
    body?.fields.includes(name)
  )
  invalid.forEach((name, index) => {
    form.setError(
      name as Path<Values>,
      { message: fieldTexts[name] },
      { shouldFocus: index === 0 }
    )
  })
  if (invalid.length > 0) return

  const message = getErrorMessage(error, messages)
  if (!message) return
  const field = body && fieldByCode[body.code]
  if (field) {
    form.setError(field, { type: body.code, message }, { shouldFocus: true })
  } else form.setError("root.api", { message })
}
