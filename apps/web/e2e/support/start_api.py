"""Starts the API for the browser tests on a new database of its own.

Run by playwright.config.ts in apps/api. Only the connection to the database server comes
from the root .env, and the name of the database is replaced. Everything else is set in
playwright.config.ts: what .env says about mail or proxies must not change a run.
"""

import asyncio
import os
import subprocess
import sys

import uvicorn
from dotenv import dotenv_values
from sqlalchemy import make_url, text
from sqlalchemy.ext.asyncio import create_async_engine

DATABASE = os.environ["E2E_DATABASE"]
PORT = int(os.environ["E2E_API_PORT"])

# An empty value would not do: the API then takes the one in .env
NOT_FOR_TESTS = ("SMTP_USER", "SMTP_PASSWORD", "FORWARDED_ALLOW_IPS", "SENTRY_DSN")


def get_server_url() -> str:
    url = os.environ.get("DATABASE_URL") or dotenv_values("../../.env")["DATABASE_URL"]
    if not url:
        raise SystemExit("DATABASE_URL is empty")
    return url


server_url = make_url(get_server_url()).set(drivername="postgresql+asyncpg")


async def recreate_database() -> None:
    if not DATABASE.endswith("_e2e"):
        raise SystemExit(f"E2E_DATABASE must end in _e2e, and it is {DATABASE!r}")
    if server_url.host not in ("localhost", "127.0.0.1", "::1"):
        raise SystemExit(
            "The browser tests drop and create a database, so DATABASE_URL must point "
            f"to this machine, and it points to {server_url.host!r}"
        )
    server = create_async_engine(
        server_url.set(database="postgres"), isolation_level="AUTOCOMMIT"
    )
    async with server.connect() as connection:
        # Without FORCE: fails if another run is using this database
        await connection.execute(text(f'DROP DATABASE IF EXISTS "{DATABASE}"'))
        await connection.execute(text(f'CREATE DATABASE "{DATABASE}"'))
    await server.dispose()


asyncio.run(recreate_database())

for name in NOT_FOR_TESTS:
    os.environ.pop(name, None)
url = server_url.set(database=DATABASE)
os.environ["DATABASE_URL"] = url.render_as_string(hide_password=False)

# This one still reads .env, where FORWARDED_ALLOW_IPS and our header would not go together
migration_env = {k: v for k, v in os.environ.items() if k != "CLIENT_IP_HEADER"}
subprocess.run(
    [sys.executable, "-m", "alembic", "upgrade", "head"], check=True, env=migration_env
)

# apps/api itself, as uvicorn's own command does
sys.path.insert(0, os.getcwd())
# The API looks for ../../.env once, when its settings are imported. From this folder
# there is none
os.chdir("app")
from app.core.config import settings  # noqa: E402

os.chdir("..")
assert settings.SMTP_USER is None

# The address of a test comes from CLIENT_IP_HEADER, not from a proxy
uvicorn.run("app.main:app", port=PORT, proxy_headers=False, access_log=False)
