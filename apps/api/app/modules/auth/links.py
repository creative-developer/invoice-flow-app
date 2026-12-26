"""One-time links sent by email. The caller commits.

A person has at most one working link of each kind: a new one takes the place of
the previous one, and using or cancelling a link deletes it.
"""

import uuid
from datetime import datetime, timedelta

from fastapi import status
from sqlalchemy import ColumnElement, and_, delete, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ErrorCode, Refusal
from app.modules.auth.models import EmailedLink, LinkKind
from app.modules.auth.security import create_random_token, hash_random_token

LINK_LIFETIMES = {
    LinkKind.CONFIRM_EMAIL: timedelta(hours=24),
    LinkKind.RESET_PASSWORD: timedelta(hours=1),
}


class LinkExpired(Refusal):
    status_code = status.HTTP_410_GONE
    code = ErrorCode.LINK_EXPIRED
    message = "This link has expired, has been used or was never valid"


class LinkForAnotherAccount(Refusal):
    status_code = status.HTTP_403_FORBIDDEN
    code = ErrorCode.LINK_FOR_ANOTHER_ACCOUNT
    message = "This link is for a different account"


async def create_link(
    session: AsyncSession, *, kind: LinkKind, person_id: uuid.UUID, now: datetime
) -> str:
    """The token to put in the link. It cancels the person's previous link."""
    token = create_random_token()
    values = {
        "token_hash": hash_random_token(token),
        "expires_at": now + LINK_LIFETIMES[kind],
    }
    await session.execute(
        insert(EmailedLink)
        .values(person_id=person_id, kind=kind, **values)
        .on_conflict_do_update(
            index_elements=[EmailedLink.person_id, EmailedLink.kind], set_=values
        )
    )
    return token


def _is_working_link(kind: LinkKind, token: str, now: datetime) -> ColumnElement[bool]:
    return and_(
        EmailedLink.kind == kind,
        EmailedLink.token_hash == hash_random_token(token),
        EmailedLink.expires_at > now,
    )


async def find_link_person(
    session: AsyncSession, *, kind: LinkKind, token: str, now: datetime
) -> uuid.UUID:
    """The person the link was sent to. It goes on working, so `use_link` decides."""
    person_id = await session.scalar(
        select(EmailedLink.person_id).where(_is_working_link(kind, token, now))
    )
    if not person_id:
        raise LinkExpired
    return person_id


async def use_link(
    session: AsyncSession, *, kind: LinkKind, token: str, now: datetime
) -> uuid.UUID:
    """The person the link was sent to. The link does not work again."""
    # One statement, so of two simultaneous requests only one gets the person
    person_id: uuid.UUID | None = await session.scalar(
        delete(EmailedLink)
        .where(_is_working_link(kind, token, now))
        .returning(EmailedLink.person_id)
    )
    if not person_id:
        raise LinkExpired
    return person_id


async def cancel_link(
    session: AsyncSession, *, kind: LinkKind, person_id: uuid.UUID
) -> None:
    """Make the person's link stop working, if there is one."""
    await session.execute(
        delete(EmailedLink).where(
            EmailedLink.person_id == person_id, EmailedLink.kind == kind
        )
    )
