import axios, { AxiosError, CanceledError, isAxiosError, isCancel } from "axios"
import type { ZodError, ZodType } from "zod"

import { ErrorResponse, type ErrorCode } from "./generated/model"
import {
  announceSessionChange,
  isLeaving,
  rememberSignIn,
  rememberSignOut,
  withSessionLock,
} from "./session"

declare module "axios" {
  interface AxiosRequestConfig {
    // Answer 401 as it is, without renewing the session
    isRefreshSkipped?: boolean
  }
}

const baseConfig = {
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000",
  // The session is only in cookies, and the API is on another origin
  withCredentials: true,
  timeout: 10_000,
  // Lets us tell a timeout from an aborted request
  transitional: { clarifyTimeoutError: true },
}

const REFRESH_URL = "/api/v1/auth/refresh"
const SIGN_OUT_URL = "/api/v1/auth/sign-out"

// These set or clear the session cookies
const CHANGES_SESSION = new Set([
  "/api/v1/auth/sign-in",
  "/api/v1/auth/sign-up",
  SIGN_OUT_URL,
])

const api = axios.create(baseConfig)

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly body: ErrorResponse | null
  ) {
    super(body?.message ?? `HTTP ${status}`)
    this.name = "ApiError"
  }
}

// The API succeeded, but its answer does not match the contract
export class InvalidResponseError extends Error {
  constructor(
    readonly url: string,
    readonly issues: ZodError["issues"]
  ) {
    super("The API answer does not match the contract")
    this.name = "InvalidResponseError"
  }
}

// The browser gave us no answer: no connection, a timeout, or no CORS headers
export class NetworkError extends Error {
  constructor(readonly isTimeout: boolean) {
    super("No answer from the API")
    this.name = "NetworkError"
  }
}

export const isCanceled = (error: unknown) => isCancel(error)

export const hasErrorCode = (error: unknown, code: ErrorCode) =>
  error instanceof ApiError && error.body?.code === code

export const isNotSignedIn = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 401 &&
  hasErrorCode(error, "not_signed_in")

// An axios error goes no further: its config holds the request, with a password
function toClientError(error: unknown) {
  if (isCancel(error) || !isAxiosError(error)) return error
  if (!error.response) {
    return new NetworkError(error.code === AxiosError.ETIMEDOUT)
  }
  const body = ErrorResponse.safeParse(error.response.data)
  return new ApiError(error.response.status, body.success ? body.data : null)
}

let refreshing: Promise<unknown> | null = null

// Requests that fail together wait for one refresh. Resolves to null or an error.
// Sent past `api`, so that its own 401 does not start another refresh
function refreshOnce() {
  refreshing ??= withSessionLock(() =>
    axios.post(REFRESH_URL, null, baseConfig).then(() => null, toClientError)
  ).finally(() => {
    refreshing = null
  })
  return refreshing
}

api.interceptors.response.use(undefined, async (error: unknown) => {
  const clientError = toClientError(error)
  const config = isAxiosError(error) ? error.config : undefined
  // A wrong password is also a 401, but refreshing would not help
  if (!config || config.isRefreshSkipped || !isNotSignedIn(clientError)) {
    throw clientError
  }

  const refreshError = await refreshOnce()
  // Another person may have signed in meanwhile: do not repeat this for them
  if (isLeaving() || config.signal?.aborted) throw new CanceledError()
  if (refreshError) throw refreshError
  return api.request({ ...config, isRefreshSkipped: true })
})

type RequestOptions = {
  method?: string
  headers?: Record<string, string>
  body?: unknown
  signal?: AbortSignal
  schema?: ZodType
}

async function send(
  url: string,
  { body, ...config }: Omit<RequestOptions, "schema">
) {
  if (!CHANGES_SESSION.has(url)) {
    return api.request({ ...config, url, data: body })
  }
  // isRefreshSkipped: a refresh would wait for the lock that we hold
  const response = await withSessionLock(() =>
    api.request({ ...config, url, data: body, isRefreshSkipped: true })
  )
  // First, so that the tabs that hear the news find it
  if (url === SIGN_OUT_URL) rememberSignOut()
  else rememberSignIn()
  announceSessionChange()
  return response
}

export async function httpClient<T>(
  url: string,
  { schema, ...options }: RequestOptions = {}
): Promise<T> {
  const { data, status } = await send(url, options)

  if (status === 204) return undefined as T
  // A body without a schema cannot be checked: the API route needs a named model
  if (!schema) throw new InvalidResponseError(url, [])

  const result = schema.safeParse(data)
  if (!result.success) throw new InvalidResponseError(url, result.error.issues)
  return result.data as T
}

// Orval imports these two names into the generated code
export type ErrorType<_Error> = Error
export type BodyType<Body> = Body
