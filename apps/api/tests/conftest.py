from collections.abc import AsyncGenerator
from dataclasses import dataclass
from typing import Any

import pytest
from emails.message import Message as OutgoingEmail
from httpx import ASGITransport, AsyncClient
from sqlalchemy import make_url, text
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine

from app.core.config import settings
from app.core.db import Base, get_db
from app.main import app

# Tests never touch the database the app is configured with: they run against
# a sibling database named "<name>_test", recreated from scratch on every run.
APP_DATABASE_URL = make_url(str(settings.DATABASE_URL))
TEST_DATABASE_URL = APP_DATABASE_URL.set(database=f"{APP_DATABASE_URL.database}_test")


async def recreate_test_database() -> None:
    name = TEST_DATABASE_URL.database
    if not name or not name.endswith("_test"):
        raise RuntimeError(f"Refusing to reset {name!r}: not a test database")
    server = create_async_engine(
        TEST_DATABASE_URL.set(database="postgres"), isolation_level="AUTOCOMMIT"
    )
    async with server.connect() as conn:
        await conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        await conn.execute(text(f'CREATE DATABASE "{name}"'))
    await server.dispose()


# asyncpg connections belong to the event loop that opened them. A session-scoped
# backend keeps every test and fixture on one loop, so they can share the engine.
@pytest.fixture(scope="session")
def anyio_backend() -> str:
    return "asyncio"


@pytest.fixture(scope="session")
async def engine() -> AsyncGenerator[AsyncEngine]:
    await recreate_test_database()
    test_engine = create_async_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    async with test_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield test_engine
    await test_engine.dispose()


@pytest.fixture(scope="session", autouse=True)
async def db(engine: AsyncEngine) -> AsyncGenerator[AsyncSession]:
    async def get_test_db() -> AsyncGenerator[AsyncSession]:
        async with AsyncSession(engine, expire_on_commit=False) as session:
            yield session

    app.dependency_overrides[get_db] = get_test_db
    async with AsyncSession(engine, expire_on_commit=False) as session:
        yield session
    app.dependency_overrides.clear()


@pytest.fixture(scope="module")
async def client() -> AsyncGenerator[AsyncClient]:
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://testserver",
        follow_redirects=True,
    ) as c:
        yield c


@dataclass
class SentEmail:
    to: str
    subject: str
    html: str


@pytest.fixture
def outbox(monkeypatch: pytest.MonkeyPatch) -> list[SentEmail]:
    """Every email the app sends during the test, kept here instead of going out."""
    sent: list[SentEmail] = []

    def capture(self: OutgoingEmail, to: str, **_: Any) -> None:
        sent.append(SentEmail(to=to, subject=self.subject, html=self.html))

    monkeypatch.setattr(OutgoingEmail, "send", capture)
    return sent
