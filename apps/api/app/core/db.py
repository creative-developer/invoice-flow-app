from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app import crud
from app.core.config import settings
from app.models import User
from app.schemas import UserCreate

engine = create_async_engine(str(settings.DATABASE_URL), pool_pre_ping=True)


# Tables are created by Alembic migrations, not here
async def init_db(session: AsyncSession) -> None:
    user = await session.scalar(
        select(User).where(User.email == settings.FIRST_SUPERUSER)
    )
    if not user:
        user_in = UserCreate(
            email=settings.FIRST_SUPERUSER,
            password=settings.FIRST_SUPERUSER_PASSWORD,
            is_superuser=True,
        )
        await crud.create_user(session=session, user_create=user_in)
