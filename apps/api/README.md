# api

FastAPI service for invoice-app: SQLAlchemy 2 Async with asyncpg on PostgreSQL, Pydantic schemas, Alembic migrations, JWT auth, managed with [uv](https://docs.astral.sh/uv/).

Started from [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) (commit `a79cf1c`, MIT, see `LICENSE.full-stack-fastapi-template`). Only its backend was kept, and its demo `Item` resource was removed.

## Layout

```
app/
  main.py         FastAPI app, CORS, router
  api/            joins the modules' routes, health check
  modules/        one folder per module; other code imports only its public.py
    auth/         people, passwords, sign-in and password recovery
      public.py   what the rest of the app may use
      routes.py   endpoints
      deps.py     dependencies: current user
      service.py  data access and rules; the route commits
      models.py   SQLAlchemy models (database tables)
      schemas.py  Pydantic models (requests and responses)
      security.py password hashing and tokens
      emails.py   messages, with their templates in email_templates/
  core/           settings, DB engine and session, sending email, Sentry
  alembic/        migrations
tests/            pytest suite, runs against PostgreSQL
scripts/          prestart, lint, format, test
openapi.json      API contract, the source of the web app's TypeScript client
```

The module rules are in [ADR 0001](../../docs/adr/0001-modular-monolith.md). Import Linter checks them in `scripts/lint.sh`; its contracts are in `pyproject.toml`.

## Commands

The repo-root `Makefile` wraps these. From `apps/api/`:

| Task | Command |
| --- | --- |
| Install | `uv sync` |
| Migrate | `uv run bash scripts/prestart.sh` |
| Dev server (http://localhost:8000/docs) | `uv run fastapi dev` |
| Tests with coverage | `uv run bash scripts/test.sh` |
| Lint (mypy, ty, ruff, Import Linter) | `uv run bash scripts/lint.sh` |
| Format | `uv run bash scripts/format.sh` |

Settings come from the repo-root `.env` (copy `.env.example`). Tests and migrations need PostgreSQL: `make services` from the root. Tests never touch the configured database: they recreate a sibling `<name>_test` database on every run (`tests/conftest.py`).

## Migrations

After changing a model in a module's `models.py`:

```bash
uv run alembic revision --autogenerate -m "Add invoice table"
uv run alembic upgrade head
```

Review and commit the generated file in `app/alembic/versions/`.

## API contract

After changing an endpoint or schema, run `make openapi` from the root. It rewrites `openapi.json` and regenerates the client in `apps/web/lib/api/generated/`. Commit both.

## Emails

Templates are plain HTML with Jinja placeholders in a module's `email_templates/`, filled in by `generate_*_email()` in its `emails.py` and sent by `app/core/email.py`. In development, Mailpit catches them at http://localhost:8025.
