"""What the module does with people and passwords. The caller commits."""

from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.auth.models import User
from app.modules.auth.schemas import UserRegister
from app.modules.auth.security import get_password_hash, verify_password

# Password hashing is slow on purpose, so it runs in a thread: on the event loop
# it would hold up every other request.


async def create_user(*, session: AsyncSession, user_in: UserRegister) -> User:
    user = User(
        email=user_in.email,
        full_name=user_in.full_name,
        hashed_password=await run_in_threadpool(get_password_hash, user_in.password),
    )
    session.add(user)
    await session.flush()
    return user


async def set_password(*, user: User, password: str) -> None:
    user.hashed_password = await run_in_threadpool(get_password_hash, password)


async def get_user_by_email(*, session: AsyncSession, email: str) -> User | None:
    statement = select(User).where(User.email == email)
    return await session.scalar(statement)


# Dummy hash to use for timing attack prevention when user is not found
# This is an Argon2 hash of a random password, used to ensure constant-time comparison
DUMMY_HASH = "$argon2id$v=19$m=65536,t=3,p=4$MjQyZWE1MzBjYjJlZTI0Yw$YTU4NGM5ZTZmYjE2NzZlZjY0ZWY3ZGRkY2U2OWFjNjk"


async def authenticate(
    *, session: AsyncSession, email: str, password: str
) -> User | None:
    user = await get_user_by_email(session=session, email=email)
    if not user:
        # Prevent timing attacks by running password verification even when user doesn't exist
        # This ensures the response time is similar whether or not the email exists
        await run_in_threadpool(verify_password, password, DUMMY_HASH)
        return None
    verified, updated_password_hash = await run_in_threadpool(
        verify_password, password, user.hashed_password
    )
    if not verified:
        return None
    if updated_password_hash:
        user.hashed_password = updated_password_hash
    return user
