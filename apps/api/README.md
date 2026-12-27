# api

FastAPI service for invoice-app: SQLAlchemy 2 Async with asyncpg on PostgreSQL, Pydantic schemas, Alembic migrations, JWT auth, managed with [uv](https://docs.astral.sh/uv/).

Started from [fastapi/full-stack-fastapi-template](https://github.com/fastapi/full-stack-fastapi-template) (commit `a79cf1c`, MIT, see `LICENSE.full-stack-fastapi-template`). Only its backend was kept, and its demo `Item` resource was removed.

## Layout

```
app/
  main.py         FastAPI app, CORS, router
  api/            joins the modules' routes, health check
  use_cases/      actions that join several modules, each with its route beside it:
                  sign-up, reading the current person
  modules/        one folder per module; other code imports only its public.py
    workspaces/   workspaces and who belongs to them
    auth/         people, passwords, sessions, emailed links and limits
      public.py   what the rest of the app may use
      routes.py   endpoints
      deps.py     dependencies: the signed-in person
      service.py  data access and rules; the route commits
      models.py   SQLAlchemy models (database tables)
      schemas.py  Pydantic models (requests and responses)
      security.py password hashing and tokens
      passwords.py rules for a new password
      links.py    one-time links sent by email
      limits.py   limits on repeated actions, counted in PostgreSQL
      email_domains.py refuses temporary addresses; holds the exceptions list
      cookies.py  the two session cookies
      emails.py   messages, with their templates in email_templates/
  core/           settings, DB engine and session, clock, client's IP, error shape,
                  origin check, sending email, Sentry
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
| Dev server (http://localhost:8000/docs) | `FORWARDED_ALLOW_IPS= uv run fastapi dev` |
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

After changing an endpoint or schema, run `make openapi` from the root. It rewrites `openapi.json` and regenerates the client in `apps/web/src/shared/api/generated/`. Commit both.

## Requests from the web app

- The session is in two `HttpOnly`, `Secure` cookies, `access_token` and `refresh_token`.
- The access token lives 10 minutes. After a `not_signed_in` answer the web app must call `POST /api/v1/auth/refresh`, which replaces both cookies, and repeat the request. If the refresh gets the same answer, the person has to sign in again.
- A request that changes data needs an `Origin` header equal to `FRONTEND_HOST`. The "Try it out" button in `/docs` sends the API's own address, so it works only for reading. With curl, add `-H "Origin: http://localhost:3000"`.
- An expected refusal is answered with `{"code", "message", "fields", "retry_after"}` (`app/core/errors.py`). The web app relies on `code`.

## The client's IP

Limits on one IP take it from the `ClientIp` dependency (`app/core/client_ip.py`): an IPv4 address or an IPv6 `/64` prefix. By default it is the connection's address and no proxy is trusted: the Dockerfile, `compose.yml` and `make api` set `FORWARDED_ALLOW_IPS` to an empty value. Set it, even if empty, in any other way of starting the server, because without it uvicorn trusts a proxy on the same machine. A deployment behind a proxy sets either `FORWARDED_ALLOW_IPS` or `CLIENT_IP_HEADER` (`../../.env.example`), or everyone shares one limit. The API does not start with both. Before launch, run the check in [the research note](../../docs/research/client-ip-behind-proxy.md#pre-launch-check). The counted address is logged whenever a limit on one IP is hit.

## Limits on load

- A request body has at most 64 KB (`app/main.py`), and a larger one gets a 413. A route that takes files needs its own `max_body_size`.
- At most 4 passwords are hashed at once in each worker, about 64 MB each (`app/modules/auth/security.py`). No database connection is held meanwhile.
- PostgreSQL ends a statement after 20 seconds, a wait for a lock after 10, and an idle transaction after 30 (`app/core/db.py`). Migrations have no such limits.

Outside development the API serves no `/docs`, and does not start with a default secret or a `SECRET_KEY` shorter than 32 characters.

## Temporary email addresses

Sign-up refuses the domains in the `disposable-email-domains` package, and their subdomains. Dependabot (`../../.github/dependabot.yml`) opens a pull request each week when the package has a new version; merge it once CI passes. If a domain was listed by mistake, add it to `EXCEPTIONS` in `app/modules/auth/email_domains.py`.

## Emails

Templates are plain HTML with Jinja placeholders in a module's `email_templates/`, filled in by `generate_*_email()` in its `emails.py` and sent by `app/core/email.py` as a background task after the commit. A failed send is only logged. In development, Mailpit catches them at http://localhost:8025.
