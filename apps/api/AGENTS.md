# api

FastAPI service. Python 3.14, uv, SQLAlchemy 2 Async with asyncpg, Pydantic, PostgreSQL, Alembic. `README.md` has the layout and commands.

- Run every command from `apps/api/` through `uv run`. Add dependencies with `uv add`, never by editing `uv.lock`.
- Settings are read in `app/core/config.py` from the repo-root `.env` (`../../.env`). A new setting goes in `app/core/config.py`, `../../.env.example`, and `../../compose.yml` if the container needs it.
- Code lives in modules under `app/modules/`, by the rules of `../../docs/adr/0001-modular-monolith.md`. Import another module only through its `public.py`; `lint-imports` (part of `scripts/lint.sh`) enforces this. Module functions do not commit: the route or use case commits once. The one exception: a `SavedRefusal` (`app/core/errors.py`), such as one that counts an attempt, is committed by the database session itself.
- In a module, database models live in `models.py`, request and response models (Pydantic) in `schemas.py`. Keep them separate.
- Refuse an expected case by raising a `Refusal` subclass with a new `ErrorCode` (`app/core/errors.py`), and list it in the route's `responses=describe_refusals(...)`. Codes are stable: never rename one.
- Take the time from the `Now` dependency (`app/core/clock.py`), never `datetime.now()`, so tests can move it with the `clock` fixture.
- `app/api/main.py` refuses data-changing requests without the web app's `Origin` on every route. In tests, `open_browser()` and the `client` fixture send it.
- Database access is async: `await` every `AsyncSession` call that does I/O. Run blocking work (password hashing, sending email) through `run_in_threadpool` in an `async def`, or it stalls every other request.
- Tests and `scripts/prestart.sh` need PostgreSQL: `make services` from the repo root. Tests run against a throwaway `<name>_test` database that `tests/conftest.py` recreates each run, and the API is pointed at it through `app.dependency_overrides[get_db]`. Use the `db` fixture or `get_db` in tests, never `app.core.db.engine`, which is the real database. Tests are `async def` and share one event loop.
- A model change needs an Alembic revision (`uv run alembic revision --autogenerate -m "..."`). Review the generated file before committing it.
- An endpoint or schema change needs `make openapi` from the repo root, which updates `openapi.json` and the web client. Commit both.
- operationIds are route function names (`generate_operation_id` in `app/main.py`), so keep route function names unique and descriptive: they become the TypeScript SDK's function names.
- Before finishing: `uv run bash scripts/lint.sh` and `uv run bash scripts/test.sh` must pass.
