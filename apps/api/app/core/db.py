from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends
from sqlalchemy import URL
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings
from app.core.errors import SavedRefusal


def create_app_engine(url: str | URL) -> AsyncEngine:
    return create_async_engine(
        url,
        pool_pre_ping=True,
        # Otherwise the text of an error, which goes to the logs and Sentry, holds
        # emails and password hashes
        hide_parameters=True,
        # Seconds to wait for a free connection
        pool_timeout=10,
        connect_args={
            # Also notices a server that stopped answering
            "command_timeout": 30,
            # In milliseconds. A stuck request must not hold a connection or a lock
            # for ever. Migrations have their own engine, without these limits.
            "server_settings": {
                "statement_timeout": "20000",
                "lock_timeout": "10000",
                "idle_in_transaction_session_timeout": "30000",
            },
        },
    )


engine = create_app_engine(str(settings.DATABASE_URL))


# Tables are created by Alembic migrations, not here
class Base(DeclarativeBase):
    pass


@asynccontextmanager
async def open_session(engine: AsyncEngine) -> AsyncGenerator[AsyncSession]:
    """A session for one request. The route commits, except after a `SavedRefusal`."""
    # Expired attributes would reload on access, which an async session cannot do
    async with AsyncSession(engine, expire_on_commit=False) as session:
        try:
            yield session
        except SavedRefusal:
            await session.commit()
            raise


async def get_db() -> AsyncGenerator[AsyncSession]:
    async with open_session(engine) as session:
        yield session


SessionDep = Annotated[AsyncSession, Depends(get_db)]
