# Entry point for the whole monorepo. Each target runs the native tool of its app:
# uv in apps/api, pnpm in apps/web.
API := apps/api
WEB := apps/web

.DEFAULT_GOAL := help
.PHONY: help install services migrate api web openapi lint test test-web test-e2e format

help: ## Show this help
	@grep -E '^[a-z0-9-]+:.*## ' $(MAKEFILE_LIST) | awk -F':.*## ' '{printf "  \033[36m%-10s\033[0m %s\n", $$1, $$2}'

install: ## Install API and web dependencies
	cd $(API) && uv sync
	cd $(WEB) && pnpm install

services: ## Start PostgreSQL and Mailpit in Docker
	docker compose up -d --wait db mailpit

migrate: ## Apply migrations
	cd $(API) && uv run bash scripts/prestart.sh

# Empty means that no proxy is trusted. Unset, uvicorn would trust one on this machine.
api: export FORWARDED_ALLOW_IPS ?=
api: ## Run the API with reload on http://localhost:8000
	cd $(API) && uv run fastapi dev

web: ## Run the web app on http://localhost:3000
	cd $(WEB) && pnpm dev

openapi: ## Export the API contract and regenerate the TypeScript client
	cd $(API) && uv run python -c "import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))" > openapi.json
	cd $(WEB) && pnpm generate:api

lint: ## Lint and type-check both apps
	cd $(API) && uv run bash scripts/lint.sh
	cd $(WEB) && pnpm lint && pnpm typecheck

test: ## Run API tests (needs `make services`)
	cd $(API) && uv run bash scripts/test.sh

test-web: ## Run web tests
	cd $(WEB) && pnpm test

test-e2e: ## Run browser tests on their own API and database (needs `make services`)
	cd $(WEB) && pnpm test:e2e

format: ## Format both apps
	cd $(API) && uv run bash scripts/format.sh
	cd $(WEB) && pnpm format
