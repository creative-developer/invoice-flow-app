# Web app architecture

How the code in `apps/web` is organised and how data travels between the API and the screen. It follows Feature-Sliced Design (FSD); Next.js does the routing. Domain terms come from the [glossary](../../../GLOSSARY.md).

How the screens look is decided in the Pencil file ([Appearance](#appearance)), and what the access screens say in [#58](https://github.com/creative-developer/invoice-flow-app/issues/58).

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
| `widgets` | A large block used on several screens | `app-layout`, the frame of the signed-in pages |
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
│   ├── widgets/              # access-layout and app-layout: the frames of the pages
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
│       └── lib/
├── e2e/                      # Playwright tests
├── eslint/fsd-boundaries.mjs
└── orval.config.ts
```

The root `app/` belongs to Next.js and `src/app/` to FSD. They do not clash: while the root `app/` exists, Next.js looks for routes only there.

Each layer has an alias in `tsconfig.json`: `@app/*` is `./src/app/*`, and the same for `@screens`, `@widgets`, `@features`, `@entities` and `@shared`.

A slice is divided into `ui/` (components), `api/` (reads), `model/` (hooks, schemas, helpers, types). Create a folder, a slice or a layer when the first file needs it.

### Appearance

The Pencil file `design/InvoiceFlow-v2-1.pen` decides how everything looks. Take sizes, colors and icons from its frames, not from a component that is already there.

- [`globals.css`](../src/app/styles/globals.css) holds the design's theme colors under their names there, and its text styles as classes, such as `type-body-strong`. A `type-…` class sets the size, weight, line height and letter spacing together, so a component adds none of these to it: a style that is missing becomes a class there. The one exception is the text of a field on iOS, which is 16px, because Safari zooms the page into a field with smaller text. Tailwind's own radius scale matches the design; other radii are written out, such as `rounded-[7px]`.
- `shared/ui` holds the parts: button with its states, field, checkbox row, form notice, status icon, dialog, toast, close button, skeleton, logo. Give a button `isLoading` while its request runs: it shows the loader, cannot be pressed and keeps the focus.
- [`AccessLayout`](../src/widgets/access-layout/ui/access-layout.tsx) puts the dark panel beside the form from 1024 px. The panel is decoration, hidden from screen readers, and is scaled as one picture. Its headline is text in Geist, the only use of that font, in the style `type-display`. Its pixels are units of the picture, so it grows and shrinks with it.
- [`AppLayout`](../src/widgets/app-layout/ui/app-layout.tsx) is the frame of the signed-in pages: the logo, the guard and the reminder to confirm the email.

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

[`src/shared/api/error-messages.ts`](../src/shared/api/error-messages.ts) holds one general text for each code. The type makes a new code fail `pnpm typecheck` until it has a text. A feature can pass `getErrorMessage` its own texts as the second argument; `formatWait` turns `retry_after` into words for them. A toast takes the same text on two lines from `getErrorLines`. Words that become links are in `linkWords`: build a message from them, and a new wording keeps its link. A text that a screen also shows without an error, such as `LINK_EXPIRED` or `SESSION_ENDED`, is exported from there.

One text is not from there: a failed sign-out always says "Could not sign you out. Please try again.", whatever the reason, as #58 decided.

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
3. **Other tabs reload at once** when someone signs in or out. When a person returns to a tab, it also checks again who is signed in. A page that the browser keeps for its Back button is hidden when it is left, and loads anew when it is back.
4. **If sign-out fails, the person stays**, with a message that does not vanish and a way to try again.
5. **After a request that ends sessions without the lock, call sign-out too**: signing out on all devices, and resetting the password. It clears the cookies in turn. If that call fails, do not report the reset as failed. Signing out on the other devices is not such a request: this session goes on, so do not call sign-out after it.

### Who may open a page

| Route | Signed in | Not signed in |
| --- | --- | --- |
| `/` and the rest of the app | Opens | Goes to `/sign-in` |
| `/sign-in`, `/sign-up`, `/request-password-reset` | Goes to `/` | Opens |
| `/confirm-email` | Opens | Goes to `/sign-in`, then back |
| `/reset-password` | Opens | Opens |

A full page load clears memory, so what the sign-in page needs to know travels in a small record in the tab's `sessionStorage`: [`sign-in-record.ts`](../src/features/auth/model/helpers/sign-in-record.ts). It says why the person is there, and the sign-in form shows the text for that reason.

| Reason | Who saves it | After signing in |
| --- | --- | --- |
| `session_ended` | `SignedInOnly` | The same person returns to their page, anyone else goes to `/` |
| `confirmation_link` | The confirmation page, while the link can still be used. Not after "Email confirmed" or a dead link | Returns to the link, whoever it is |
| `password_reset` | The form for a new password | Goes to `/` |

- Call `saveSignInRecord`, then `leaveTo("/sign-in")`.
- `takeReturnAddress` gives the way back and clears the record. It accepts only an address inside the app. After an ended session the sign-in form loads the sign-in page once more, and `GuestsOnly` there finds out who has signed in. So a failed read is repeated, and the way back is not lost.
- After a reset, `password_reset` is saved at once, before the sign-out call, so that the person learns of the new password even if they leave meanwhile. The page waits for that call for 3 seconds at most. Until it has worked, `oldSessionSince` stands in the record: the old access token still works for up to 10 minutes, and without this `GuestsOnly` would send the person into the app instead of telling them that the password has changed. It counts for those 10 minutes, or until someone signs in in another tab.
- A confirmation link for another account, or one that got no answer, is not finished. If the session goes, the next person to sign in returns to it, because they may be its holder.
- Signing up and signing out clear the record too. A failed sign-out does not.
- A guest who opens a page of the app without a reason sees an ordinary sign-in page and then goes to `/`. To tell them from a person whose session ended while the page was closed, the tab also remembers whom it shows and when.
- A sign-in and a sign-out leave their time in `localStorage`, for tabs that miss the message about it. A session that was seen before a sign-out did not end by itself, so there is no notice.
- When a page shows a signed-in person, it clears an old record, except after a reset while the old session counts.
- While the page is leaving (`isLeaving`), the guards write nothing: a late answer is about a session that is over, and the record is already for the next page.
- The return address can hold the token of a link. Never log the record or put it into the address of another page. For the same reason [`next.config.ts`](../next.config.ts) tells the browser to send only the origin as the referrer, and keeps the addresses of the links out of the output of `next dev`.

While we do not know, the page shows loading. If the API does not answer, it shows the error and a retry button. **A signed-in person never sees the sign-in or sign-up form, not even for a moment.**

Two guards in `features/auth` do this, and both show `SessionCheck` until they know.

- [`SignedInOnly`](../src/features/auth/ui/session-guards/signed-in-only.tsx) also reloads the page when it notices that someone else has signed in. A failed check in the background does not close a page that is already open. The page of an emailed link gives it a `signInReason`, so that a guest returns to the link.
- [`GuestsOnly`](../src/features/auth/ui/session-guards/guests-only.tsx) keeps the form on the page once it knows that this is a guest, so that a later check does not lose what they typed.
- [`SessionCheck`](../src/features/auth/ui/session-guards/session-check.tsx) shows loading, or the error with "Try again", which stays while the check runs again. The frame around it, such as `AccessLayout`, comes from the route's layout.

They hide the interface, they do not protect data. Only the API does that.

## 7. Where code goes

### Entities: reading

An entity reads data and never changes it.

The example is [`current-person`](../src/entities/current-person/index.ts).

**Write a mapper only when the data must change its shape.** The current person needs none, so the entity keeps the generated type and the API's names, such as `email_confirmed`.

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

A feature is a whole topic, such as `auth` with sign-in, sign-up, sign-out, email confirmation and password recovery. It is not one slice for each action.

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
    ├── request-password-reset/
    ├── reset-password/
    ├── confirm-email/
    └── confirm-email-reminder/
```

A form extends the generated schema with what the contract cannot say, and holds the text for each invalid field: [`sign-in-schema.ts`](../src/features/auth/model/schemas/sign-in-schema.ts), [`sign-up-schema.ts`](../src/features/auth/model/schemas/sign-up-schema.ts).

A hook joins the form and the generated mutation: [`use-sign-up-form.ts`](../src/features/auth/model/hooks/use-sign-up-form.ts), [`use-sign-in-form.ts`](../src/features/auth/model/hooks/use-sign-in-form.ts). [`useSingleSend`](../src/features/auth/model/hooks/use-single-send.ts) stops a second press that comes before the button is drawn as disabled.

Every form shows API errors in one way: under a field if the error belongs to it, otherwise above the form. [`show-form-error.ts`](../src/features/auth/model/helpers/show-form-error.ts) does it.

The component, such as [`SignUpForm`](../src/features/auth/ui/sign-up-form/sign-up-form.tsx), registers the fields, shows `errors.<field>` under each, gives `errors.root?.api` to `AccessForm` and `isPending` to `SubmitButton`. When a second feature has a form, move `showFormError` to `shared/api`.

- **The access components draw the whole page under the logo, with its heading.** [`FormPage`](../src/features/auth/ui/form-page.tsx) is a page with a form, and `AccessForm` in the same file places the message above the fields. Its `SubmitButton` is disabled until the scripts have loaded, and the form has `method="post"`: otherwise the browser could send a form that came from the server itself, with the password in the address. [`Outcome`](../src/features/auth/ui/outcome.tsx) is a page that tells what came of an emailed link: a circle with an icon, a title, a text and a button. The height at which each page stands comes from [`page-places.ts`](../src/features/auth/ui/page-places.ts).
- When a page changes in place, as [`ResetPassword`](../src/features/auth/ui/reset-password/reset-password.tsx) does, each state is an `Outcome` or a `FormPageState` with a `key` of its own. The title of the new state takes the focus, so that a screen reader says it.
- **The API judges a reset link only when the new password is submitted**, so the form always opens. Only an address without a token is dead at once. "Request a new link" shows the request form in place: `/request-password-reset` is closed to a signed-in person, and a reset link works for them too.
- Field names stay as in the API, so that `fields` in its refusal match the form.
- Link one access page to another with [`AccessLink`](../src/features/auth/ui/access-link.tsx). It carries the typed email over in memory, never in the address.
- After an action, the feature that ran it refreshes the reads it changed, using the generated key functions.
- **The email confirmation link is used without a button, once we know that a person is signed in.** A guest signs in first and comes back to it. It works once, and React runs effects twice in development, so [`use-confirm-email.ts`](../src/features/auth/model/hooks/use-confirm-email.ts) sends it only once. After success it refreshes the current person. After `link_expired` it reads them again too, because only they tell a used link from an expired one. A link for another account is refused with `link_for_another_account` and keeps working for its holder.
- [`ConfirmEmailReminder`](../src/features/auth/ui/confirm-email-reminder/confirm-email-reminder.tsx) stands once, in the layout of the signed-in pages. Closed, it is back on the next page load, so do not put it on a screen: there it would come back with every page. The layout keeps room for it at the end of the page, so that it covers nothing for good. After "Sent." and "Too many attempts." it has no "Send again", and the toast itself takes the focus of the button that is gone. After any other failure the button stays.
- The forms check an email with [`email-schema.ts`](../src/features/auth/model/schemas/email-schema.ts), because the generated check refuses addresses that the API takes, such as `o&m@example.com`. Known limit: both accept only Latin addresses, while the API also accepts addresses such as `анна@почта.рф`.

### Slots

A slot is a prop through which a layer above passes in a ready component. **Use one only when slices of one layer must appear inside each other and there is no simpler way.** The first slice needs none.

```tsx
// The invoice feature leaves a place, and the screen fills it from another feature
<InvoiceList toolbar={<ExportButton />} />
```

### Screens and routes

A screen places components from `features` and `widgets`, adds a heading if they have none and passes on values from the address. It has no forms, requests or rules, and no `model/`. The home screen reads the person's name itself: it is a placeholder until the invoice list.

```
app/
├── layout.tsx               # QueryProvider, Inter, styles
├── error.tsx, global-error.tsx, not-found.tsx    # planned, not there yet
├── (guest)/
│   ├── layout.tsx           # <AccessLayout> with <GuestsOnly>
│   ├── sign-in/page.tsx
│   ├── sign-up/page.tsx
│   └── request-password-reset/page.tsx
├── (private)/
│   ├── layout.tsx           # <AppLayout>, with <SignedInOnly> and <ConfirmEmailReminder>
│   └── page.tsx             # the address /
├── confirm-email/           # <AccessLayout> with <SignedInOnly signInReason>
│   ├── layout.tsx
│   └── page.tsx
└── reset-password/          # <AccessLayout> without a guard: open to everyone
    ├── layout.tsx
    └── page.tsx
```

A `page.tsx` only returns its screen. `confirm-email` and `reset-password` also read `token` from `searchParams`, which is a Promise in this version of Next.js. The emails point to `/confirm-email` and `/reset-password`, so these two addresses cannot change. Never log their tokens.

[`QueryProvider`](../src/app/providers/query-provider.tsx) creates its client in state, `useState(createQueryClient)`, so that people never share a cache on the server.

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

Render a component that calls the API with `renderWithApi` from [`src/shared/api/test-render.tsx`](../src/shared/api/test-render.tsx).

Playwright is set up in [`playwright.config.ts`](../playwright.config.ts). Each run builds the web app and starts its own API on a new database, so it needs `make services`, the root `.env` for the connection to the database server, which must be on this machine, and once `pnpm exec playwright install chromium`. The tests are in `e2e/`, and import `test` from [`e2e/support/test.ts`](../e2e/support/test.ts): it gives each test an IP address of its own, because the API limits sign-ups from one address, and a person whose email no other test uses.

These session scenarios belong there:

1. Sign up, sign out, sign in. The page `/` shows the person's name.
2. A signed-in person who opens `/sign-in` lands on `/`, and the form never appears.
3. Two tabs: signing out in one closes the other, and signing in opens it.
4. Signing out during a refresh, in the same tab and in another one: afterwards `/me` answers 401. Send the answer to the refresh right after the answer to sign-out. **This test must fail when the lock is removed**; with a merely slow refresh it passes either way. [`held-refresh.ts`](../e2e/support/held-refresh.ts) delays the answers in a small proxy in front of the API. Playwright's `route.fetch` stores the cookies too early.
5. A failed sign-out keeps the person on the page, and the second attempt works.
6. A guest types an email, leaves the tab and returns: the text is still there.
7. The browser brings a page back as it was after the session has ended: nothing of the person is seen. [`back-forward-cache.spec.ts`](../e2e/back-forward-cache.spec.ts) runs in the full Chromium, because the headless shell of the other tests never keeps a page.

## 10. The first slice

**In:** sign-up, sign-in, sign-out, email confirmation, password recovery, and a home page with the person's name. Email confirmation is in because the API sends that link right after sign-up.

**Later:** changing the password, changing the name, signing out on all or on the other devices, a store, and everything about invoices.

### Moving from the current code

The files are in their layers, and the tools, sign-up, sign-in, sign-out, email confirmation, password recovery, the home page and the session across tabs work.

If shadcn adds `use-mobile.ts`, it fails our lint: rewrite it with `useSyncExternalStore`.

## 11. Adding something new

1. Add the API route with a clear function name and a named response model, then run `make openapi`.
2. A read goes in `entities`, with a mapper only if the shape must change.
3. A form or an action goes in the `features` topic it belongs to.
4. Put the component on a screen, and the screen in a route.
5. Run `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm test:e2e`.

Workspaces, file upload, CSV download and invoice lists bring their own questions. Their tickets decide them and add the rules here.
