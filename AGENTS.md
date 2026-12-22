# invoice-app

Monorepo. This file holds repo-wide rules only. Each project carries its own `AGENTS.md` / `CLAUDE.md`: before working inside a project, read the pair in that project's folder.

- `apps/web/`: Next.js app (pnpm, Node 22). See `apps/web/AGENTS.md`.
- `apps/api/`: FastAPI app (Python 3.14, uv). See `apps/api/AGENTS.md`.

The apps share no package manager and no code. Their contract is `apps/api/openapi.json`, from which `make openapi` generates the web app's TypeScript SDK. Run commands through the root `Makefile` (`make help`) or the app's own tool inside its folder.

Root files: `Makefile`, `compose.yml` (PostgreSQL, Mailpit, Adminer, api), `.env.example` (copy to `.env`; read by compose and the API), `.nvmrc`.

## Commits and pull requests

- Commit subject: `<type>: <summary> (#<ticket>)`, for example `feat: add sign-up with a workspace (#31)`. GitHub then shows the commit on that ticket. Work without a ticket leaves the number out.
- `Closes #<ticket>` goes in the pull request body, so the ticket closes on merge.

## Agent skills

Matt Pocock's skills (github.com/mattpocock/skills) are installed project-level in `.claude/skills/`, pinned by `skills-lock.json`. Update them with `npx skills@latest update` under Node 22+ (the `skills` CLI rejects the default Node 20: `nvm use 22` first). An update overwrites local edits to skill files.

### Issue tracker

GitHub Issues on `creative-developer/invoice-flow-app`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.

`docs/spec/product-spec.md` is the original product idea and is no longer updated. ADRs, the glossary and GitHub issues win over it; use it only for what they do not cover.
