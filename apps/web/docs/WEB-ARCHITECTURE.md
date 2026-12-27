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
│       ├── config/           # settings, such as the support address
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

`make openapi` exports the contract and runs `pnpm generate:api`, which runs Orval with [`orval.config.ts`](../orval.config.ts). An Orval warning fails the command.

- **Every API route answers with a named model.** Orval passes the response schema on only for a named one. Today only `health_check` breaks this rule, and the web app does not call it.
- Commit `openapi.json` and the generated code together with the API change.
- Names come from the API: the function `sign_in` with the tag `auth` becomes `useSignIn` in `generated/endpoints/auth/auth`. Need another name? Change the API.
- Do not write request functions, `useQuery`, `useMutation`, cache keys or response types by hand.
- For a form, take the schema that the generated function names in its parameter: `SignInForm`, not `SignInBody`.

## 5. Requests and errors

### The HTTP client

[`src/shared/api/http-client.ts`](../src/shared/api/http-client.ts) sends every request. It renews the session, checks each answer against the contract and turns every failure into one of the errors in the table below. The generated functions call it; nothing else should.

The browser calls the API directly, never through a Server Action or a route handler: the API refuses a request that changes data without our `Origin`, and the Next.js server does not send one.

Zod drops unknown fields, so a new field in an answer breaks nothing. A new value in a list, such as a new error code, does not pass. **Release the web app that knows the value before the API that sends it.**

### Retries and failures

[`src/shared/api/query-client.ts`](../src/shared/api/query-client.ts) decides what is repeated, reports the end of the session and logs an answer outside the contract, without its values.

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

[`src/shared/api/error-messages.ts`](../src/shared/api/error-messages.ts) holds one general text for each code. The type makes a new code fail `pnpm typecheck` until it has a text. A feature can pass `getErrorMessage` its own texts as the second argument; `formatWait` turns `retry_after` into words for them.

The support address is in [`src/shared/config/support.ts`](../src/shared/config/support.ts). It is a placeholder until launch.

The API's `message` is for developers and never reaches the screen.

### Addresses

- The site and the API must share one main domain over HTTPS, such as `app.example.com` and `api.example.com`. On two different domains, or on two `vercel.app` addresses, the browser does not send the cookies.
- `FRONTEND_HOST` in the API must be exactly the site's address. Locally open `http://localhost:3000`, not `127.0.0.1`.
- `NEXT_PUBLIC_API_URL` is fixed when the site is built.

## 6. The session

Why it works this way: [ADR 0002](../../../docs/adr/0002-two-token-session.md).

The API keeps two tokens in `HttpOnly` cookies, so no script can read them: an access token for 10 minutes and a refresh token that renews it. The client renews the session when a request gets `401 not_signed_in`, then repeats that request once.

[`src/shared/api/session.ts`](../src/shared/api/session.ts) keeps the tabs from getting in each other's way: the turns, the news of a sign-in or sign-out, and leaving a page.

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

The rule is in [`eslint/fsd-boundaries.mjs`](../eslint/fsd-boundaries.mjs), and its tests are beside it.

`eslint-disable` comments do not work in `app/` and `src/`; a rare exception goes in the config, where review sees it. If the layers or aliases change, change the rule too.

When the rule stops you: join the slices in a layer above, move the common code down, or merge two slices that always change together.

## 9. Tests

| Tool | What it checks |
| --- | --- |
| Vitest with MSW | The HTTP client: one shared refresh, no loop, no refresh after a wrong password, a refused answer outside the contract |
| Vitest with React Testing Library | Forms: each error in its place, no empty password sent, no second submit |
| Vitest with ESLint's `RuleTester` | The import rule: each kind of import, aliases and relative paths |
| Playwright | The session, because several tabs and real cookies exist only in a browser |

Vitest is set up in [`vitest.config.mts`](../vitest.config.mts) and [`vitest.setup.ts`](../vitest.setup.ts). The setup starts the MSW server of [`src/shared/api/test-server.ts`](../src/shared/api/test-server.ts) for every test: give it the answers with `server.use`. A request without an answer fails.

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

The files are in their layers, and the aliases, the import rule, the API client and Vitest with MSW work. What is left:

1. Install `react-hook-form` and `@hookform/resolvers`, and for development `@playwright/test`. Each comes with the first code that uses it.
2. Give Playwright its own CI job.
3. Build the slice.

If shadcn adds `use-mobile.ts`, it fails our lint: rewrite it with `useSyncExternalStore`.

## 11. Adding something new

1. Add the API route with a clear function name and a named response model, then run `make openapi`.
2. A read goes in `entities`, with a mapper only if the shape must change.
3. A form or an action goes in the `features` topic it belongs to.
4. Put the component on a screen, and the screen in a route.
5. Run `pnpm lint`, `pnpm typecheck` and `pnpm test`.

Workspaces, file upload, CSV download and invoice lists bring their own questions. Their tickets decide them and add the rules here.
