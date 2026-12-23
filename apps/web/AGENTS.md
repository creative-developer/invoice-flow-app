<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# web

- Node 22 (repo-root `.nvmrc`, run `nvm use`) and pnpm. Run commands from `apps/web/`.
- Call the API only through the generated SDK in `lib/api/generated/` (`import { readCurrentPerson } from "@/lib/api/generated"`). Never edit that folder: `make openapi` from the repo root regenerates it from `apps/api/openapi.json`. The base URL is set in `lib/api/config.ts` from `NEXT_PUBLIC_API_URL` (default `http://localhost:8000`).
- Before finishing: `pnpm lint` and `pnpm typecheck` must pass.
