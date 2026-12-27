<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# web

- Node 22 (repo-root `.nvmrc`, run `nvm use`) and pnpm. Run commands from `apps/web/`.
- The code follows Feature-Sliced Design. Before adding or moving a file, read `docs/WEB-ARCHITECTURE.md`: it says where code goes and how to name it.
  - The root `app/` holds only Next.js routes. Everything else is in `src/<layer>/`, and a layer imports only from the layers after it: `app`, `screens`, `widgets`, `features`, `entities`, `shared`.
  - Each layer has an alias, such as `@shared/ui/button`. Import a slice from outside only through its `index.ts` (`@features/auth`), and use relative paths inside it. `app` and `shared` have no slices or `index.ts`: import the file itself.
  - ESLint checks this (`eslint/fsd-boundaries.mjs`), and `eslint-disable` has no effect in `app/` and `src/`. When it stops you, move the code. Section 8 of that document covers the rare exception.
- Call the API only through the client that Orval generates in `src/shared/api/generated/`, and only from `entities`, `features` and `shared/api`: `import { useSignIn } from "@shared/api/generated/endpoints/auth/auth"`, and types and Zod schemas from `@shared/api/generated/model`. Never edit that folder: `make openapi` from the repo root regenerates it from `apps/api/openapi.json`.
  - Requests go through `src/shared/api/http-client.ts` (axios). It renews the session, checks answers and throws `ApiError`, `NetworkError` or `InvalidResponseError`. Do not import axios elsewhere or call `fetch`. It takes the base URL from `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`).
  - Take the text of an error from `getErrorMessage` in `src/shared/api/error-messages.ts`, never from the API's `message`. One exception, decided in #58: a failed sign-out always says "Could not sign you out. Please try again." A new error code needs a text there, or `pnpm typecheck` fails.
- Tests run with `pnpm test` (Vitest), or `make test-web` from the repo root. Put a test beside the file it checks, as `<name>.test.ts` or `.test.tsx` (`.test.mjs` in `eslint/`). A test of several files in one folder takes the name of the folder: `session-guards/session-guards.test.tsx`. Tests in the root `app/` do not run. MSW stands in for the API: give answers with `server.use` from `@shared/api/test-server`.
  - Render a component that calls the API with `renderWithApi` from `@shared/api/test-render`.
- Browser tests run with `pnpm test:e2e` (Playwright), or `make test-e2e` from the repo root. They need `make services`, the root `.env` and, once, `pnpm exec playwright install chromium`. Put them in `e2e/` and import `test` from `e2e/support/test.ts`.
  - A run builds the app and starts its own API and web server on ports 8100 and 3100. It drops and creates the database `app_e2e`, and never touches `app`.
  - To run in two worktrees at once, give one of them other values: `E2E_API_PORT=8101 E2E_WEB_PORT=3101 E2E_DATABASE=app_2_e2e pnpm test:e2e`. The name of the database must end in `_e2e`. Mailpit is shared: look for messages by the address of the test's `newPerson`.
  - The build stays in `.next` with the address of the test API. Run `pnpm build` again before `pnpm start`.
- Before finishing: `pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm test:e2e` must pass. A lint warning, such as an unused import or type, fails `pnpm lint` and `pnpm build`: fix the cause.
