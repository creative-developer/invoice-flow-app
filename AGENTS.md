# invoice-app

Monorepo. This file holds repo-wide rules only. Each project carries its own `AGENTS.md` / `CLAUDE.md`: before working inside a project, read the pair in that project's folder.

- `frontend/`: Next.js app (pnpm). See `frontend/AGENTS.md`.
- `backend/`: planned; it gets its own `AGENTS.md` / `CLAUDE.md` when created.

## Agent skills

Matt Pocock's skills (github.com/mattpocock/skills) are installed project-level in `.claude/skills/`, pinned by `skills-lock.json`. Update them with `npx skills@latest update` under Node 22+ (the `skills` CLI rejects the default Node 20: `nvm use 22` first). An update overwrites local edits to skill files.

### Issue tracker

GitHub Issues on `creative-developer/invoice-flow-app`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

The five default labels: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
