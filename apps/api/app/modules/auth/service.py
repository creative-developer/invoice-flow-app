"""What the module does with people and passwords. The caller commits."""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from fastapi import status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.email import EmailData
from app.core.errors import ErrorCode, NotSignedIn, Refusal
from app.modules.auth.email_domains import check_email_domain
from app.modules.auth.emails import generate_confirm_email_email
from app.modules.auth.limits import count_attempt
from app.modules.auth.links import create_link, use_link
from app.modules.auth.models import CountedAction, LinkKind, User, UserSession
from app.modules.auth.passwords import check_new_password
from app.modules.auth.security import (
    create_access_token,
    create_random_token,
    get_password_hash,
    hash_random_token,
    verify_password,
)

# Password hashing is slow on purpose, so it runs in a thread: on the event loop
# it would hold up every other request.


REFRESH_TOKEN_LIFETIME = timedelta(days=1)


class EmailTaken(Refusal):
    status_code = status.HTTP_409_CONFLICT
    code = ErrorCode.EMAIL_TAKEN
    message = "Someone has already signed up with this email"


@dataclass(frozen=True)
class Person:
    id: uuid.UUID
    name: str
    email: str
    email_confirmed: bool


@dataclass(frozen=True)
class SessionTokens:
    access_token: str
    refresh_token: str
    refresh_token_lifetime: timedelta


async def create_person(
    session: AsyncSession, *, name: str, email: str, password: str, now: datetime
) -> uuid.UUID:
    check_new_password(password)
    check_email_domain(email)
    # The unique index decides, so of two simultaneous sign-ups one is refused
    person_id: uuid.UUID | None = await session.scalar(
        insert(User)
        .values(
            email=email,
            full_name=name,
            hashed_password=await run_in_threadpool(get_password_hash, password),
            created_at=now,
        )
        .on_conflict_do_nothing(index_elements=[func.lower(User.email)])
        .returning(User.id)
    )
    if not person_id:
        raise EmailTaken
    return person_id


async def get_person(session: AsyncSession, person_id: uuid.UUID) -> Person | None:
    user = await session.get(User, person_id)
    if not user:
        return None
    return Person(
        id=user.id,
        name=user.full_name,
        email=user.email,
        email_confirmed=user.email_confirmed_at is not None,
    )


async def create_confirmation_message(
    session: AsyncSession, *, person_id: uuid.UUID, now: datetime
) -> EmailData:
    """Count the message and create its link. Send the message after the commit."""
    person = await get_person(session, person_id)
    if not person:
        raise NotSignedIn
    await count_attempt(
        session,
        action=CountedAction.CONFIRMATION_MESSAGE,
        subject=person.email.lower(),
        now=now,
    )
    token = await create_link(
        session, kind=LinkKind.CONFIRM_EMAIL, person_id=person_id, now=now
    )
    return generate_confirm_email_email(email_to=person.email, token=token)


async def confirm_email(session: AsyncSession, *, token: str, now: datetime) -> None:
    person_id = await use_link(
        session, kind=LinkKind.CONFIRM_EMAIL, token=token, now=now
    )
    await session.execute(
        update(User).where(User.id == person_id).values(email_confirmed_at=now)
    )


async def start_session(
    session: AsyncSession, *, person_id: uuid.UUID, now: datetime
) -> SessionTokens:
    refresh_token = create_random_token()
    session.add(
        UserSession(
            person_id=person_id,
            refresh_token_hash=hash_random_token(refresh_token),
            created_at=now,
            expires_at=now + REFRESH_TOKEN_LIFETIME,
        )
    )
    await session.flush()
    return SessionTokens(
        access_token=create_access_token(person_id, now=now),
        refresh_token=refresh_token,
        refresh_token_lifetime=REFRESH_TOKEN_LIFETIME,
    )


async def set_password(*, user: User, password: str) -> None:
    user.hashed_password = await run_in_threadpool(get_password_hash, password)


async def get_user_by_email(*, session: AsyncSession, email: str) -> User | None:
    statement = select(User).where(func.lower(User.email) == func.lower(email))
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
