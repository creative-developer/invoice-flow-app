from collections.abc import AsyncGenerator
from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import Depends
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession, create_async_engine
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings
from app.core.errors import SavedRefusal

engine = create_async_engine(str(settings.DATABASE_URL), pool_pre_ping=True)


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
