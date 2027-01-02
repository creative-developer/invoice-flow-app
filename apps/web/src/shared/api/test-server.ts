import { http, HttpResponse } from "msw/http"
import { setupServer } from "msw/node"

import type { ErrorCode, ErrorResponse } from "./generated/model"

// Stands in for the API in tests. vitest.setup.ts starts it and forgets the answers
// after each test. A request without an answer fails
export const server = setupServer()

export const apiUrl = (path: string) =>
  `${process.env.NEXT_PUBLIC_API_URL}/api/v1${path}`

// A refusal in the shape of apps/api/app/core/errors.py
export const refuse = (
  status: number,
  code: ErrorCode,
  details: Partial<Pick<ErrorResponse, "fields" | "retry_after">> = {}
) =>
  HttpResponse.json<ErrorResponse>(
    {
      code,
      message: "For developers only",
      fields: [],
      retry_after: null,
      ...details,
    },
    { status }
  )

export const noContent = () => new HttpResponse(null, { status: 204 })

export { http, HttpResponse }
