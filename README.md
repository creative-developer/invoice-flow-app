# invoice-app

Invoicing app. A monorepo with two apps:

| App | Stack |
| --- | --- |
| [`apps/web`](apps/web) | Next.js, React, TypeScript, Tailwind CSS, shadcn/ui; pnpm |
| [`apps/api`](apps/api) | FastAPI, SQLAlchemy 2 Async, PostgreSQL, Alembic; uv |

FastAPI's OpenAPI schema is the contract between them: `make openapi` exports it to `apps/api/openapi.json` and generates a typed TypeScript SDK in `apps/web/src/shared/api/generated/`. A breaking API change shows up as a type error in the web app.

## Requirements

Node 22 (`nvm use`) with pnpm, Python 3.14 with [uv](https://docs.astral.sh/uv/), Docker.

## Getting started

```bash
cp .env.example .env
```

```bash
make install
```

```bash
make services
```

```bash
make migrate
```

Then run each app in its own terminal:

```bash
make api
```

```bash
make web
```

`make help` lists every command.

| Service | URL |
| --- | --- |
| Web | http://localhost:3000 |
| API docs | http://localhost:8000/docs |
| Mailpit (caught emails) | http://localhost:8025 |
| Adminer (DB UI, `docker compose up -d adminer`) | http://localhost:8080 |

To get a user while the web app has no sign-up page, send the request with the web app's `Origin` (the API docs page cannot):

```bash
curl http://localhost:8000/api/v1/auth/sign-up -H "Origin: http://localhost:3000" \
  --json '{"name": "Anna", "email": "anna@example.com", "password": "a-long-password"}'
```

Before deploying, replace every `changethis`.

The API can also run in Docker: `docker compose run --rm api bash scripts/prestart.sh`, then `docker compose watch`.
