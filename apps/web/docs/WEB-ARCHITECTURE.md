# Web app architecture

How the code in `apps/web` is organised and how data travels between the API and the screen. It follows Feature-Sliced Design (FSD); Next.js does the routing. Domain terms come from the [glossary](../../../GLOSSARY.md).

**The code listings are temporary.** They were tested together in a throwaway copy of the app, against the real API and in a real browser. The pull request that adds a file to the project replaces its listing here with a link.

What the screens look like and say is not decided here: see [Design the sign-up, sign-in and password recovery screens](https://github.com/creative-developer/invoice-flow-app/issues/26). Texts and markup in the listings are placeholders for that ticket.

## 1. How it fits together

```
apps/api (FastAPI)
    ↓  make openapi
apps/api/openapi.json
    ↓  Orval
src/shared/api/generated/    requests, hooks, cache keys, types, Zod schemas
    ↓
entities    read data, and reshape it when needed
features    forms, actions and their interface: most of the code
    ↓
screens     put ready components on a page
    ↓
app/        Next.js routes
```

| Need | Tool |
| --- | --- |
| Framework, styles, components | Next.js 16, React 19, Tailwind CSS 4, shadcn/ui on Base UI (already here) |
| API client | Orval 8.55 generates it, axios sends the requests, Zod 4 checks the answers |
| Server data | TanStack Query 5 |
| Forms | React Hook Form with `@hookform/resolvers` |
| Tests | Vitest, React Testing Library, MSW, Playwright |

## 2. Layers

A layer imports only from the layers below it:

```
app  →  screens  →  widgets  →  features  →  entities  →  shared
```

| Layer | Holds | Example |
| --- | --- | --- |
| `app` | What the whole app needs: providers and global styles | `QueryProvider` |
| `screens` | A page put together from ready components | `sign-in` |
| `widgets` | A large block used on several screens | an app header |
| `features` | A topic in full: forms, logic, interface | `auth` |
| `entities` | Reading one domain concept, and its type | `current-person` |
| `shared` | Code that knows nothing of the domain, and the API client | `Button`, `http-client.ts` |

FSD calls the `screens` layer `pages`. We renamed it because Next.js gives a folder named `pages` its own meaning.

### Import rules

1. Import only from lower layers.
2. Slices of one layer never import each other, not even types. A layer above joins them.
3. From outside, a slice is used only through its `index.ts`. Inside a slice, use relative paths.
4. Only `entities`, `features` and `shared/api` import from `shared/api/generated`.
5. `app` and `shared` have no slices. Import the file itself, such as `@shared/ui/button`.
6. Only `http-client.ts` imports axios. Nothing calls `fetch`.

ESLint enforces rules 1 to 5 ([section 8](#8-names-and-the-import-check)).

## 3. Folders

```
apps/web/
├── app/                      # Next.js routes only
├── src/
│   ├── app/                  # FSD app layer
│   │   ├── providers/
│   │   └── styles/globals.css
│   ├── screens/
│   ├── features/
│   ├── entities/
│   └── shared/
│       ├── api/
│       │   ├── generated/    # from Orval, never edited
│       │   ├── http-client.ts
│       │   ├── session.ts
│       │   ├── query-client.ts
│       │   └── error-messages.ts
│       ├── ui/               # shadcn/ui
│       ├── hooks/
│       └── lib/
├── eslint/fsd-boundaries.mjs
└── orval.config.ts
```

The root `app/` belongs to Next.js and `src/app/` to FSD. They do not clash: while the root `app/` exists, Next.js looks for routes only there.

Each layer has an alias in `tsconfig.json`: `@app/*` is `./src/app/*`, and the same for `@screens`, `@widgets`, `@features`, `@entities` and `@shared`.

A slice is divided into `ui/` (components), `api/` (reads), `model/` (hooks, schemas, helpers, types). Create a folder, a slice or a layer when the first file needs it.

## 4. The generated client

`make openapi` exports the contract and runs `pnpm generate:api`, which runs Orval:

```ts
import { defineConfig } from "orval"

const generated = "src/shared/api/generated"

export default defineConfig({
  api: {
    input: { target: "../api/openapi.json" },
    output: {
      mode: "tags-split",
      target: `${generated}/endpoints`,
      // Zod schemas instead of plain types; the types are inferred from them
      schemas: { path: `${generated}/model`, type: "zod" },
      client: "react-query",
      // Only the shape of the generated calls. axios sends the requests; with
      // "axios" here Orval 8.55 would not pass the response schema
      httpClient: "fetch",
      clean: true,
      override: {
        mutator: { path: "src/shared/api/http-client.ts", name: "httpClient" },
        // Passes the response schema to httpClient, which checks the answer
        includeSchemaInArguments: true,
        fetch: {
          runtimeValidation: true,
          // Hooks return the body itself, not { data, status, headers }
          includeHttpResponseReturnType: false,
        },
      },
    },
  },
})
```

- **Every API route answers with a named model.** Orval passes the response schema on only for a named one. Today only `health_check` breaks this rule, and the web app does not call it.
- Commit `openapi.json` and the generated code together with the API change.
- Names come from the API: the function `sign_in` with the tag `auth` becomes `useSignIn` in `generated/endpoints/auth/auth`. Need another name? Change the API.
- Do not write request functions, `useQuery`, `useMutation`, cache keys or response types by hand.
- For a form, take the schema that the generated function names in its parameter: `SignInForm`, not `SignInBody`.

## 5. Requests and errors

### The HTTP client

```ts
// src/shared/api/http-client.ts
import axios, { AxiosError, CanceledError, isAxiosError, isCancel } from "axios"
import type { ZodError, ZodType } from "zod"

import { ErrorResponse } from "./generated/model"
import { announceSessionChange, isLeaving, withSessionLock } from "./session"

declare module "axios" {
  interface AxiosRequestConfig {
    // Answer 401 as it is, without renewing the session
    skipRefresh?: boolean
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

// These set or clear the session cookies
const CHANGES_SESSION = new Set([
  "/api/v1/auth/sign-in",
  "/api/v1/auth/sign-up",
  "/api/v1/auth/sign-out",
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

export const isNotSignedIn = (error: unknown) =>
  error instanceof ApiError &&
  error.status === 401 &&
  error.body?.code === "not_signed_in"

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
  if (!config || config.skipRefresh || !isNotSignedIn(clientError)) {
    throw clientError
  }

  const refreshError = await refreshOnce()
  // Another person may have signed in meanwhile: do not repeat this for them
  if (isLeaving() || config.signal?.aborted) throw new CanceledError()
  if (refreshError) throw refreshError
  return api.request({ ...config, skipRefresh: true })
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
  // skipRefresh: a refresh would wait for the lock that we hold
  const response = await withSessionLock(() =>
    api.request({ ...config, url, data: body, skipRefresh: true })
  )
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
```

The browser calls the API directly, never through a Server Action or a route handler: the API refuses a request that changes data without our `Origin`, and the Next.js server does not send one.

Zod drops unknown fields, so a new field in an answer breaks nothing. A new value in a list, such as a new error code, does not pass. **Release the web app that knows the value before the API that sends it.**

### Retries and failures

```ts
// src/shared/api/query-client.ts
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"

import {
  ApiError,
  InvalidResponseError,
  NetworkError,
  isNotSignedIn,
} from "./http-client"
import { reportSessionExpired } from "./session"

// Two more attempts, after 1 and 2 seconds. After a timeout the person has already
// waited long enough, so they decide
function shouldRetry(failureCount: number, error: Error) {
  const isTemporary =
    (error instanceof NetworkError && !error.isTimeout) ||
    (error instanceof ApiError && error.status >= 500)
  return isTemporary && failureCount < 2
}

function reportError(error: Error) {
  if (isNotSignedIn(error)) reportSessionExpired()
  if (error instanceof InvalidResponseError) {
    // Only the codes: the values may be personal
    console.error(
      "The API answer does not match the contract",
      error.url,
      error.issues.map((issue) => issue.code)
    )
  }
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: reportError }),
    mutationCache: new MutationCache({ onError: reportError }),
    defaultOptions: {
      // "always": otherwise a request made offline waits silently for a connection
      // instead of failing, and a mutation is sent later on its own
      queries: { retry: shouldRetry, networkMode: "always" },
      mutations: { retry: false, networkMode: "always" },
    },
  })
}
```

| What happened | Error | Is a read repeated? |
| --- | --- | --- |
| The API refused | `ApiError`, 4xx | No |
| The API failed | `ApiError`, 5xx | Twice, after 1 and 2 seconds |
| No connection, or the browser hid the answer | `NetworkError` | Twice, after 1 and 2 seconds |
| No answer in 10 seconds | `NetworkError` with `isTimeout` | No: show the error and a retry button |
| The answer does not match the contract | `InvalidResponseError` | No |
| The request was canceled | axios `CanceledError` | No, and nothing is shown |

**An action is never repeated automatically.** After a timeout or an `InvalidResponseError` it may already have been done, so let the person check before they try again.

`NetworkError` does not prove that the person is offline. FastAPI answers an unexpected failure without CORS headers, and the browser hides such an answer. The text must not blame their connection.

### Texts

`shared` holds one general text for each code. The type makes a new code fail `pnpm typecheck` until it has a text. A feature can pass its own texts as the second argument.

```ts
// src/shared/api/error-messages.ts
import type { ErrorCode, ErrorResponse } from "./generated/model"
import { ApiError, NetworkError, isCanceled } from "./http-client"

type Messages = Record<ErrorCode, string | ((body: ErrorResponse) => string)>

const GENERAL_MESSAGE = "Something went wrong. Please try again later."

// 90 → "2 minutes", 86400 → "24 hours"
function formatWait(seconds: number) {
  const [value, unit] =
    seconds < 3600 ? [seconds / 60, "minute"] : [seconds / 3600, "hour"]
  return new Intl.NumberFormat("en", {
    style: "unit",
    unit,
    unitDisplay: "long",
  }).format(Math.ceil(value))
}

const messages: Messages = {
  disposable_email: "Use a permanent email address.",
  email_taken: "This email is already in use.",
  foreign_origin: GENERAL_MESSAGE,
  invalid_request: "Check the highlighted fields.",
  link_expired: "This link has expired or has already been used.",
  link_for_another_account: "This link is for a different account.",
  not_signed_in: "Please sign in again.",
  password_too_common: "This password is too common.",
  password_too_long: "The password must have at most 128 characters.",
  password_too_short: "The password must have at least 8 characters.",
  too_many_attempts: ({ retry_after }) =>
    retry_after === null
      ? "Too many attempts. Please try again later."
      : `Too many attempts. Try again in ${formatWait(retry_after)}.`,
  wrong_current_password: "The current password is wrong.",
  wrong_email_or_password: "Wrong email or password.",
}

// A feature can replace the general text for a code with its own.
// null: nothing to show, because the request was canceled
export function getErrorMessage(
  error: Error,
  ownMessages?: Partial<Messages>
): string | null {
  if (isCanceled(error)) return null
  if (error instanceof NetworkError) {
    return "Could not reach the server. Please try again."
  }
  if (!(error instanceof ApiError) || !error.body) return GENERAL_MESSAGE
  const { code } = error.body
  const message = ownMessages?.[code] ?? messages[code]
  return typeof message === "string" ? message : message(error.body)
}
```

The API's `message` is for developers and never reaches the screen.

### Addresses

- The site and the API must share one main domain over HTTPS, such as `app.example.com` and `api.example.com`. On two different domains, or on two `vercel.app` addresses, the browser does not send the cookies.
- `FRONTEND_HOST` in the API must be exactly the site's address. Locally open `http://localhost:3000`, not `127.0.0.1`.
- `NEXT_PUBLIC_API_URL` is fixed when the site is built.

## 6. The session

Why it works this way: [ADR 0002](../../../docs/adr/0002-two-token-session.md).

The API keeps two tokens in `HttpOnly` cookies, so no script can read them: an access token for 10 minutes and a refresh token that renews it. The client renews the session when a request gets `401 not_signed_in`, then repeats that request once.

```ts
// src/shared/api/session.ts
// The session itself is in HttpOnly cookies, which all tabs share and no script
// can read. This file keeps the tabs from getting in each other's way.

const NAME = "session"
const EXPIRED = "session-expired"

let channel: BroadcastChannel | undefined
let isLeavingPage = false

// Created on first use: this file is also loaded on the server
function getChannel() {
  return (channel ??= new BroadcastChannel(NAME))
}

// Everything that sets or clears the session cookies takes turns across the tabs.
// Otherwise a late answer to a refresh could undo a sign-out
export async function withSessionLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks.request(NAME, action)
}

// Tells the other tabs that someone signed in or out
export function announceSessionChange() {
  getChannel().postMessage(null)
}

// A full page load, so that nothing of the previous person stays in memory
export function leaveTo(path: string) {
  if (isLeavingPage) return
  isLeavingPage = true
  window.location.replace(path)
}

export function reloadPage() {
  isLeavingPage = true
  window.location.reload()
}

export const isLeaving = () => isLeavingPage

export function reportSessionExpired() {
  window.dispatchEvent(new Event(EXPIRED))
}

export function onSessionExpired(listener: () => void) {
  window.addEventListener(EXPIRED, listener)
  return () => window.removeEventListener(EXPIRED, listener)
}

// Reloads the page when it may show the wrong person
export function watchSessionChange() {
  const tabs = getChannel()
  // The browser can bring back a page from its history as it was
  const onPageShow = (event: PageTransitionEvent) => {
    if (event.persisted) reloadPage()
  }
  tabs.addEventListener("message", reloadPage)
  window.addEventListener("pageshow", onPageShow)
  return () => {
    tabs.removeEventListener("message", reloadPage)
    window.removeEventListener("pageshow", onPageShow)
  }
}
```

### Rules

1. **Signing in, signing up, signing out and renewing take turns across all tabs.** Without this, a late answer to a refresh brings back the cookies that sign-out has just cleared. The turn is taken in `http-client.ts`. A new API route that sets or clears the session cookies must be added to `CHANGES_SESSION`.
2. **After sign-in, sign-up, sign-out and the end of a session, load the page anew** with `leaveTo`, never with the Next.js router. Memory is then empty, and nothing of the previous person can appear.
3. **Other tabs reload at once** when someone signs in or out. When a person returns to a tab, it also checks again who is signed in.
4. **If sign-out fails, the person stays**, with a message that does not vanish and a way to try again.
5. **After a request that ends sessions without the lock, call sign-out too**: signing out on all devices, and resetting the password. It clears the cookies in turn. If that call fails, do not report the reset as failed. Signing out on the other devices is not such a request: this session goes on, so do not call sign-out after it.

### Who may open a page

| Route | Signed in | Not signed in |
| --- | --- | --- |
| `/` and the rest of the app | Opens | Goes to `/sign-in` |
| `/sign-in`, `/sign-up`, `/request-password-reset` | Goes to `/` | Opens |
| `/confirm-email` | Opens | Goes to `/sign-in`, then back |
| `/reset-password` | Opens | Opens |

After signing in, the person returns to the page they were sent from, but only to an address inside the app. If their session ended and someone else signs in, they go to `/`. Never put the token of a link into the address of `/sign-in`.

While we do not know, the page shows loading. If the API does not answer, it shows the error and a retry button. **A signed-in person never sees the sign-in or sign-up form, not even for a moment.**

Two components in `features/auth` do this:

```tsx
// src/features/auth/ui/session-guards/signed-in-only.tsx
"use client"

import { useEffect, useRef, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import {
  leaveTo,
  onSessionExpired,
  reloadPage,
  watchSessionChange,
} from "@shared/api/session"

import { SessionCheck } from "./session-check"

export function SignedInOnly({ children }: { children: ReactNode }) {
  const { data: person, error, refetch } = useCurrentPerson()
  const shownPersonId = useRef<string>(undefined)

  useEffect(() => watchSessionChange(), [])
  useEffect(() => onSessionExpired(() => leaveTo("/sign-in")), [])

  // The query runs again when the person returns to the tab. If a message from
  // another tab was lost, this still notices that someone else has signed in
  useEffect(() => {
    if (!person) return
    shownPersonId.current ??= person.id
    if (shownPersonId.current !== person.id) reloadPage()
  }, [person])

  // A failed check in the background does not close a page that is already open
  if (person) return children
  // On a 401 the page is already leaving for /sign-in
  const shownError = isNotSignedIn(error) ? null : error
  return <SessionCheck error={shownError} onRetry={() => void refetch()} />
}
```

```tsx
// src/features/auth/ui/session-guards/guests-only.tsx
"use client"

import { useEffect, useState, type ReactNode } from "react"

import { useCurrentPerson } from "@entities/current-person"
import { isNotSignedIn } from "@shared/api/http-client"
import { leaveTo, watchSessionChange } from "@shared/api/session"

import { SessionCheck } from "./session-check"

export function GuestsOnly({ children }: { children: ReactNode }) {
  const { data: person, error, refetch } = useCurrentPerson()
  // Remembered, because the query is "pending" again each time it repeats, and
  // removing the form would lose what the person has typed
  const [isGuest, setIsGuest] = useState(false)
  if (!isGuest && isNotSignedIn(error)) setIsGuest(true)

  useEffect(() => watchSessionChange(), [])
  useEffect(() => {
    if (person) leaveTo("/")
  }, [person])

  if (isGuest && !person) return children
  return <SessionCheck error={error} onRetry={() => void refetch()} />
}
```

```tsx
// src/features/auth/ui/session-guards/session-check.tsx
import { getErrorMessage } from "@shared/api/error-messages"
import { Button } from "@shared/ui/button"
import { Skeleton } from "@shared/ui/skeleton"

type SessionCheckProps = {
  // null while we wait
  error: Error | null
  onRetry: () => void
}

// Shown until we know whether the person is signed in
export function SessionCheck({ error, onRetry }: SessionCheckProps) {
  const message = error && getErrorMessage(error)
  if (!message) return <Skeleton className="h-svh" />
  return (
    <div role="alert">
      <p>{message}</p>
      <Button onClick={onRetry}>Try again</Button>
    </div>
  )
}
```

They hide the interface, they do not protect data. Only the API does that.

## 7. Where code goes

### Entities: reading

An entity reads data and never changes it.

```ts
// src/entities/current-person/api/use-current-person.ts
import { useReadCurrentPerson } from "@shared/api/generated/endpoints/current-person/current-person"

export const useCurrentPerson = () => useReadCurrentPerson()
```

```ts
// src/entities/current-person/index.ts
export type { CurrentPerson } from "@shared/api/generated/model"

export { useCurrentPerson } from "./api/use-current-person"
```

**Write a mapper only when the data must change its shape.** The current person needs none, so the entity exports the generated type and keeps the API's names, such as `email_confirmed`.

A date does need one. The API sends a string; the screen needs a text to show and a `Date` to compare:

```ts
export type DateModel = {
  formatted: { date: string | null; time: string | null } | null
  date: Date | null
  raw: string | number | null
}
```

- The mapper goes in the entity's `model/` and is passed to the generated hook as `select`. The cache keeps the API's answer, and components get the model.
- **Build a date without a time from its parts**: `new Date(2026, 11, 20)`. `new Date("2026-12-20")` means midnight in UTC and shows December 19 in New York.
- Money follows the same idea. Its model is decided with the first invoice screen.

### Features: doing

A feature is a whole topic, such as `auth` with sign-in, sign-up, sign-out and email confirmation. It is not one slice for each action.

```
features/auth/
├── index.ts                  # only what screens and routes use
├── model/
│   ├── hooks/                # use-sign-in-form.ts, use-sign-up-form.ts, …
│   ├── schemas/              # sign-in-schema.ts, sign-up-schema.ts
│   └── helpers/              # show-form-error.ts
└── ui/
    ├── session-guards/
    ├── sign-in-form/
    ├── sign-up-form/
    ├── sign-out-button/
    └── confirm-email/
```

A form extends the generated schema with what the contract cannot say:

```ts
// src/features/auth/model/schemas/sign-in-schema.ts
import { z } from "zod"

import { SignInForm as signInRequest } from "@shared/api/generated/model"

export const signInSchema = signInRequest.extend({
  // The API counts an empty password as a wrong one, and ten block the email
  password: z.string().min(1, "Enter your password."),
})
```

```ts
// src/features/auth/model/schemas/sign-up-schema.ts
import { z } from "zod"

import { SignUpForm as signUpRequest } from "@shared/api/generated/model"

export const signUpSchema = signUpRequest.extend({
  // The API checks the rest: the longest length and the common passwords
  password: z.string().min(8, "The password must have at least 8 characters."),
})
```

A hook joins the form and the generated mutation:

```ts
// src/features/auth/model/hooks/use-sign-up-form.ts
import { zodResolver } from "@hookform/resolvers/zod"
import { useForm } from "react-hook-form"

import { useSignUp } from "@shared/api/generated/endpoints/auth/auth"
import { leaveTo } from "@shared/api/session"

import { showFormError } from "../helpers/show-form-error"
import { signUpSchema } from "../schemas/sign-up-schema"

export function useSignUpForm() {
  const form = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { name: "", email: "", password: "" },
  })

  const signUp = useSignUp({
    mutation: {
      // Signing up also signs the person in
      onSuccess: () => leaveTo("/"),
      onError: (error) =>
        showFormError(form, error, {
          email_taken: "email",
          disposable_email: "email",
          password_too_common: "password",
          password_too_long: "password",
          password_too_short: "password",
        }),
    },
  })

  return {
    form,
    handleSubmit: form.handleSubmit((data) => signUp.mutate({ data })),
    isPending: signUp.isPending || signUp.isSuccess,
  }
}
```

`use-sign-in-form.ts` is the same with `useSignIn`, `signInSchema`, the values `email`, `password` and `remember_me`, and no codes tied to a field.

Every form shows API errors in one way: under a field if the error belongs to it, otherwise above the form.

```ts
// src/features/auth/model/helpers/show-form-error.ts
import type { FieldValues, Path, UseFormReturn } from "react-hook-form"

import { getErrorMessage } from "@shared/api/error-messages"
import type { ErrorCode } from "@shared/api/generated/model"
import { ApiError } from "@shared/api/http-client"

// Puts an API error under its field, or above the form if it belongs to none
export function showFormError<Values extends FieldValues>(
  form: UseFormReturn<Values>,
  error: Error,
  fieldByCode: Partial<Record<ErrorCode, Path<Values>>> = {}
) {
  const body = error instanceof ApiError ? error.body : null

  const invalid = (body?.fields ?? []).filter(
    (name) => name in form.getValues()
  )
  for (const name of invalid) {
    form.setError(name as Path<Values>, { message: "Check this field." })
  }
  if (invalid.length > 0) return

  const message = getErrorMessage(error)
  if (!message) return
  const field = body && fieldByCode[body.code]
  form.setError(field ?? "root.api", { message })
}
```

The component registers the fields, shows `errors.<field>` under each and `errors.root?.api` above the form, and disables the button while `isPending`. When a second feature has a form, move `showFormError` to `shared/api`.

- Field names stay as in the API, so that `fields` in its refusal match the form.
- After an action, the feature that ran it refreshes the reads it changed, using the generated key functions.
- **The email confirmation link is used without a button, once we know that a person is signed in.** A guest signs in first and comes back to it. It works once, and React runs effects twice in development, so send it only once. After success, refresh the current person. A link for another account is refused with `link_for_another_account` and keeps working for its holder.
- Known limit: the generated check accepts only Latin email addresses, while the API also accepts addresses such as `анна@почта.рф`.

### Slots

A slot is a prop through which a layer above passes in a ready component. **Use one only when slices of one layer must appear inside each other and there is no simpler way.** The first slice needs none.

```tsx
// The invoice feature leaves a place, and the screen fills it from another feature
<InvoiceList toolbar={<ExportButton />} />
```

### Screens and routes

A screen places components from `features` and `widgets`, adds a heading and passes on values from the address. It has no forms, requests or rules, and no `model/`.

```
app/
├── layout.tsx               # ThemeProvider, QueryProvider, fonts, styles
├── error.tsx, global-error.tsx, not-found.tsx
├── (guest)/
│   ├── layout.tsx           # <GuestsOnly>
│   ├── sign-in/page.tsx
│   └── sign-up/page.tsx
├── (private)/
│   ├── layout.tsx           # <SignedInOnly>
│   └── page.tsx             # the address /
└── confirm-email/page.tsx
```

A `page.tsx` only returns its screen. `confirm-email` also reads `token` from `searchParams`, which is a Promise in this version of Next.js. The emails point to `/confirm-email` and `/reset-password`, so these two addresses cannot change. Never log their tokens.

`QueryProvider` creates its client in state, `useState(createQueryClient)`, so that people never share a cache on the server.

### State

| Data | Place |
| --- | --- |
| Anything from the API | TanStack Query. Never copy it elsewhere |
| Filters, sorting, page number | The address |
| Form values | React Hook Form |
| State of one component | `useState` |

A store such as Zustand comes only when something does not fit this table.

## 8. Names and the import check

| What | How | Example |
| --- | --- | --- |
| Files and folders | `kebab-case` | `sign-in-form.tsx` |
| Components and types | `PascalCase` | `SignInForm` |
| Screen | `…Screen` | `SignInScreen` |
| Mapper and its result | `map…`, `…Model` | `mapInvoice`, `InvoiceModel` |
| Function that builds a request body | `to…Body` | `toUpdateInvoiceBody` |
| Yes-or-no value of our own | `is…`, `has…`, `can…` | `isPending` |

```js
// eslint/fsd-boundaries.mjs
import path from "node:path"

const ROOT = path.resolve(import.meta.dirname, "..")
const LAYERS = ["app", "screens", "widgets", "features", "entities", "shared"]
const WITH_SLICES = ["screens", "widgets", "features", "entities"]

// "src/features/auth/ui/x.tsx" → { layer: "features", slice: "auth", rest: ["ui", "x.tsx"] }
function locate(file) {
  const [src, layer, ...parts] = path.relative(ROOT, file).split(path.sep)
  if (src !== "src" || !LAYERS.includes(layer)) return null
  if (!WITH_SLICES.includes(layer)) return { layer, slice: null, rest: parts }
  return { layer, slice: parts[0], rest: parts.slice(1) }
}

// An alias and a relative path become the same file path
function resolveImport(source, fromFile) {
  if (source.startsWith("."))
    return path.resolve(path.dirname(fromFile), source)
  if (source.startsWith("@/")) return path.join(ROOT, source.slice(2))
  const [alias, ...rest] = source.split("/")
  const layer = alias.slice(1)
  return alias.startsWith("@") && LAYERS.includes(layer)
    ? path.join(ROOT, "src", layer, ...rest)
    : null
}

function findViolation(from, to, source) {
  const isGenerated =
    to.layer === "shared" && to.rest[0] === "api" && to.rest[1] === "generated"
  const canUseGenerated =
    from?.layer === "features" ||
    from?.layer === "entities" ||
    (from?.layer === "shared" && from.rest[0] === "api")
  if (isGenerated && !canUseGenerated) return "generated"

  if (from && from.layer === to.layer && from.slice === to.slice) {
    return to.slice && !source.startsWith(".") ? "selfAlias" : null
  }
  if (from && from.layer === to.layer) return "crossImport"
  if (from && LAYERS.indexOf(to.layer) < LAYERS.indexOf(from.layer))
    return "upperLayer"

  const isPublicApi =
    to.rest.length === 0 || /^index(\.tsx?)?$/.test(to.rest.join("/"))
  if (to.slice && !isPublicApi) return "publicApi"

  return null
}

// The path of any kind of import. A computed one gives undefined
function getSource(node) {
  const path =
    node.source ??
    node.moduleReference?.expression ?? // import x = require("…")
    node.arguments?.[0] ?? // require("…")
    node.argument?.literal ??
    node.argument
  // A template string without substitutions
  if (path?.type === "TemplateLiteral" && path.expressions.length === 0) {
    return path.quasis[0].value.cooked
  }
  return path?.value
}

const boundaries = {
  meta: {
    type: "problem",
    schema: [],
    messages: {
      crossImport:
        "{{from}} cannot import {{to}}: they are on one layer. Join them in a layer above.",
      upperLayer: "{{from}} cannot import {{to}}: it is a layer above.",
      publicApi: "Import {{to}} only through its index.ts.",
      selfAlias: "Inside a slice, use a relative path.",
      generated:
        "Only entities, features and shared/api can use the code from Orval.",
    },
  },
  create(context) {
    const from = locate(context.filename)
    const name = (place) =>
      place ? [place.layer, place.slice].filter(Boolean).join("/") : "app"

    function check(node) {
      const source = getSource(node)
      if (typeof source !== "string") return
      const file = resolveImport(source, context.filename)
      const to = file && locate(file)
      const messageId = to && findViolation(from, to, source)
      if (messageId)
        context.report({
          node,
          messageId,
          data: { from: name(from), to: name(to) },
        })
    }

    return {
      ImportDeclaration: check,
      ImportExpression: check,
      ExportNamedDeclaration: check,
      ExportAllDeclaration: check,
      TSImportType: check,
      TSImportEqualsDeclaration: check,
      'CallExpression[callee.name="require"]': check,
    }
  },
}

export const fsdBoundaries = {
  files: ["app/**/*.{ts,tsx}", "src/**/*.{ts,tsx}"],
  // eslint-disable comments have no effect in these files
  linterOptions: { noInlineConfig: true },
  plugins: { fsd: { rules: { boundaries } } },
  rules: { "fsd/boundaries": "error" },
}
```

Add `fsdBoundaries` to `eslint.config.mjs` after the Next.js configs. `eslint-disable` comments do not work in `app/` and `src/`; a rare exception goes in the config, where review sees it. If the aliases change, change `resolveImport` too.

When the rule stops you: join the slices in a layer above, move the common code down, or merge two slices that always change together.

## 9. Tests

| Tool | What it checks |
| --- | --- |
| Vitest with MSW | The HTTP client: one shared refresh, no loop, no refresh after a wrong password, a refused answer outside the contract |
| Vitest with React Testing Library | Forms: each error in its place, no empty password sent, no second submit |
| Vitest with ESLint's `RuleTester` | The import rule: each kind of import, aliases and relative paths |
| Playwright | The session, because several tabs and real cookies exist only in a browser |

```ts
// vitest.config.mts
import { defineConfig } from "vitest/config"

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    environment: "jsdom",
    // The address of the jsdom page itself, so that CORS does not get in the way
    env: { NEXT_PUBLIC_API_URL: "http://localhost:3000" },
    include: ["src/**/*.test.{ts,tsx}", "eslint/**/*.test.mjs"],
    setupFiles: ["./vitest.setup.ts"],
  },
})
```

```ts
// vitest.setup.ts
// jsdom has no Web Locks. One queue is enough for one tab; the tabs themselves are
// tested in Playwright
let queue: Promise<unknown> = Promise.resolve()

Object.defineProperty(navigator, "locks", {
  value: {
    request: (_name: string, action: () => Promise<unknown>) => {
      const result = queue.then(action)
      queue = result.catch(() => undefined)
      return result
    },
  },
})
```

Playwright runs against the real API and a separate database:

1. Sign up, sign out, sign in. The page `/` shows the person's name.
2. A signed-in person who opens `/sign-in` lands on `/`, and the form never appears.
3. Two tabs: signing out in one closes the other, and signing in opens it.
4. Signing out during a refresh, in the same tab and in another one: afterwards `/me` answers 401. Send the answer to the refresh right after the answer to sign-out. **This test must fail when the lock is removed**; with a merely slow refresh it passes either way. Delay answers in a small proxy in front of the API. Playwright's `route.fetch` stores the cookies too early.
5. A failed sign-out keeps the person on the page, and the second attempt works.
6. A guest types an email, leaves the tab and returns: the text is still there.

## 10. The first slice

**In:** sign-up, sign-in, sign-out, email confirmation, and a home page with the person's name. Email confirmation is in because the API sends that link right after sign-up.

**Later:** resetting and changing the password, changing the name, signing out on all or on the other devices, widgets, a store, and everything about invoices. Do not show "Forgot password?" until its page exists.

### Moving from the current code

1. Raise `engines.node` to `>=22.19`, which Orval needs. Install `axios`, `zod`, `@tanstack/react-query`, `react-hook-form` and `@hookform/resolvers`; for development `orval`, `vitest`, `jsdom`, `msw`, `@testing-library/react` and `@playwright/test`.
2. Add the aliases, the ESLint rule and its tests, so that every moved file is checked.
3. Move the files:

   | Now | Then |
   | --- | --- |
   | `components/ui/` | `src/shared/ui/` |
   | `components/theme-provider.tsx` | `src/app/providers/theme-provider.tsx` |
   | `lib/utils.ts` | `src/shared/lib/utils.ts` |
   | `app/globals.css` | `src/app/styles/globals.css` |
   | `lib/api/` | Deleted. Orval writes to `src/shared/api/generated/` |

4. Update the paths in `components.json`, `tailwindStylesheet` in `.prettierrc`, and the generated folder in `eslint.config.mjs` and `.prettierignore`.
5. Add the Orval config and the files of sections 5 and 6. Point `generate:api` to `orval`, run `make openapi`, then remove `@hey-api/openapi-ts` and its config.
6. Add `pnpm test` to `package.json` and to the `web` job in CI, and a `test-web` target to the `Makefile`. Leave `make test` as it is: CI runs it where there is no Node.js. Playwright gets its own CI job.
7. Update `apps/web/AGENTS.md`: the new SDK path, the test command and a link to this document.
8. Build the slice.

If shadcn adds `use-mobile.ts`, it fails our lint: rewrite it with `useSyncExternalStore`.

## 11. Adding something new

1. Add the API route with a clear function name and a named response model, then run `make openapi`.
2. A read goes in `entities`, with a mapper only if the shape must change.
3. A form or an action goes in the `features` topic it belongs to.
4. Put the component on a screen, and the screen in a route.
5. Run `pnpm lint`, `pnpm typecheck` and `pnpm test`.

Workspaces, file upload, CSV download and invoice lists bring their own questions. Their tickets decide them and add the rules here.
