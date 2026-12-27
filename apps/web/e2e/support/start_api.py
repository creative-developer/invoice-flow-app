"""Starts the API for the browser tests on a new database of its own.

Run by playwright.config.ts in apps/api. The connection comes from the root .env,
only the name of the database is replaced.
"""

import asyncio
import os
import subprocess
import sys

from sqlalchemy import make_url, text
from sqlalchemy.ext.asyncio import create_async_engine

from app.core.config import settings

DATABASE = os.environ["E2E_DATABASE"]
PORT = os.environ["E2E_API_PORT"]


async def recreate_database() -> None:
    if not DATABASE.endswith("_e2e"):
        raise SystemExit(f"E2E_DATABASE must end in _e2e, and it is {DATABASE!r}")
    server = create_async_engine(
        make_url(str(settings.DATABASE_URL)).set(database="postgres"),
        isolation_level="AUTOCOMMIT",
    )
    async with server.connect() as connection:
        # Without FORCE: fails if another run is using this database
        await connection.execute(text(f'DROP DATABASE IF EXISTS "{DATABASE}"'))
        await connection.execute(text(f'CREATE DATABASE "{DATABASE}"'))
    await server.dispose()


asyncio.run(recreate_database())

url = make_url(str(settings.DATABASE_URL)).set(database=DATABASE)
os.environ["DATABASE_URL"] = url.render_as_string(hide_password=False)

subprocess.run([sys.executable, "-m", "alembic", "upgrade", "head"], check=True)
# The address of a test comes from CLIENT_IP_HEADER, not from a proxy
command = ["uvicorn", "app.main:app", "--port", PORT]
options = ["--no-proxy-headers", "--no-access-log"]
os.execv(sys.executable, [sys.executable, "-m", *command, *options])
