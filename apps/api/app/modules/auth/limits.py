"""Limits on repeated actions, counted in PostgreSQL. The caller commits."""

import logging
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import datetime, timedelta
from math import ceil

from fastapi import status
from sqlalchemy import ColumnElement, and_, delete, func, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import ErrorCode, Refusal
from app.modules.auth.models import AttemptCounter, CountedAction

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Limit:
    attempts: int
    window: timedelta


MESSAGE_LIMITS = (
    Limit(attempts=1, window=timedelta(minutes=1)),
    Limit(attempts=5, window=timedelta(hours=1)),
)

LIMITS = {
    CountedAction.CONFIRMATION_MESSAGE: MESSAGE_LIMITS,
    CountedAction.RESET_MESSAGE: MESSAGE_LIMITS,
    CountedAction.RESET_REQUEST_FROM_IP: (
        Limit(attempts=20, window=timedelta(hours=1)),
    ),
    CountedAction.SIGN_UP: (Limit(attempts=10, window=timedelta(hours=1)),),
    CountedAction.WRONG_PASSWORD_FROM_IP: (
        Limit(attempts=50, window=timedelta(minutes=15)),
    ),
}

# Their subject is an IP
ACTIONS_BY_IP = {
    CountedAction.RESET_REQUEST_FROM_IP,
    CountedAction.SIGN_UP,
    CountedAction.WRONG_PASSWORD_FROM_IP,
}

# Wrong passwords for one email are counted in a row, with no window
WRONG_PASSWORDS_BEFORE_BLOCK = 10
FIRST_BLOCK = timedelta(hours=1)
NEXT_BLOCK = timedelta(hours=24)


class TooManyAttempts(Refusal):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    code = ErrorCode.TOO_MANY_ATTEMPTS
    message = "Too many attempts. Try again after `retry_after` seconds"

    def __init__(self, retry_after: timedelta) -> None:
        self.retry_after = ceil(retry_after.total_seconds())


async def count_attempt(
    session: AsyncSession, *, action: CountedAction, subject: str, now: datetime
) -> None:
    """Count one more attempt, or refuse it uncounted if it is over a limit.

    `subject` is whose attempts are counted, such as an email or an IP. Its
    letter case does not matter.
    """
    counter = await _lock_counter(session, action=action, subject=subject)
    _refuse_if_over_limit([counter], now=now)
    _add_attempt(counter, now=now)
    await session.flush()


async def refuse_if_over_limit(
    session: AsyncSession, *, action: CountedAction, subject: str, now: datetime
) -> None:
    """Refuse early, before slow work. Counts and locks nothing: `count_attempt` does."""
    counter = await session.scalar(
        select(AttemptCounter).where(_is_counter_of(action, subject))
    )
    _refuse_if_over_limit([counter], now=now)


def _refuse_if_over_limit(
    counters: Sequence[AttemptCounter | None], *, now: datetime
) -> None:
    waits = []
    for counter in counters:
        if counter and (wait := _get_wait(counter, now=now)):
            waits.append(wait)
            if counter.action in ACTIONS_BY_IP:
                # Shows whether the real address is counted, or the hosting proxy's
                logger.warning(
                    "Limit on %s reached by IP %s", counter.action, counter.subject
                )
    if waits:
        raise TooManyAttempts(retry_after=max(waits))


def _is_counter_of(action: CountedAction, subject: str) -> ColumnElement[bool]:
    # The database lower-cases the subject here and in _lock_counter, as it does to
    # find a person by email. Python's lower() differs for some letters, which would
    # give one person several counters.
    return and_(
        AttemptCounter.action == action, AttemptCounter.subject == func.lower(subject)
    )


async def _lock_counter(
    session: AsyncSession, *, action: CountedAction, subject: str
) -> AttemptCounter:
    # The update changes nothing, but it locks the row until the transaction ends.
    # Parallel attempts wait here and then see this one.
    statement = insert(AttemptCounter).values(
        action=action, subject=func.lower(subject), attempted_at=[]
    )
    return (
        await session.scalars(
            statement.on_conflict_do_update(
                index_elements=[AttemptCounter.action, AttemptCounter.subject],
                set_={"subject": statement.excluded.subject},
            ).returning(AttemptCounter),
            execution_options={"populate_existing": True},
        )
    ).one()


def _get_wait(counter: AttemptCounter, *, now: datetime) -> timedelta | None:
    """How long until the next attempt is allowed, or None if it is allowed now."""
    if counter.action == CountedAction.WRONG_PASSWORD_FOR_EMAIL:
        return _get_block(counter.attempted_at, now=now)
    waits = []
    for limit in LIMITS[counter.action]:
        recent = [at for at in counter.attempted_at if at > now - limit.window]
        if len(recent) >= limit.attempts:
            # Allowed again when the oldest of the last `attempts` leaves the window
            waits.append(recent[-limit.attempts] + limit.window - now)
    return max(waits, default=None)


def _get_block(attempted_at: list[datetime], *, now: datetime) -> timedelta | None:
    # Nothing is counted during a block, so the last attempt is the one that began it
    if not attempted_at or len(attempted_at) % WRONG_PASSWORDS_BEFORE_BLOCK:
        return None
    is_first = len(attempted_at) == WRONG_PASSWORDS_BEFORE_BLOCK
    ends_at = attempted_at[-1] + (FIRST_BLOCK if is_first else NEXT_BLOCK)
    return ends_at - now if ends_at > now else None


def _add_attempt(counter: AttemptCounter, *, now: datetime) -> None:
    kept = counter.attempted_at
    if limits := LIMITS.get(counter.action):
        longest_window = max(limit.window for limit in limits)
        kept = [at for at in kept if at > now - longest_window]
    # Sorted, because a request that waited for the lock may have started earlier
    counter.attempted_at = sorted([*kept, now])


@dataclass(frozen=True)
class PasswordAttempt:
    """One try at the password of `email`, which nobody may have signed up with.

    First `refuse_if_over_limit`, then the slow password check, then `lock`, and
    only then the answer. The lock is not held during the check, and looks at the
    limits again, so parallel attempts over a limit learn nothing about their
    password. All of it is the same whether or not the email is known.
    """

    email: str
    client_ip: str

    async def refuse_if_over_limit(self, session: AsyncSession, now: datetime) -> None:
        _refuse_if_over_limit(
            [
                await session.scalar(select(AttemptCounter).where(_is_counter_of(*key)))
                for key in self._keys
            ],
            now=now,
        )

    async def lock(self, session: AsyncSession, now: datetime) -> None:
        """Make parallel attempts wait until the commit, or refuse this one.

        To avoid a deadlock, lock the person only after this.
        """
        _refuse_if_over_limit(await self._lock_counters(session), now=now)

    async def count_as_wrong(self, session: AsyncSession, now: datetime) -> None:
        """Only after `lock`. Refuse the request with a `SavedRefusal`."""
        for counter in await self._lock_counters(session):
            _add_attempt(counter, now=now)
        await session.flush()

    async def _lock_counters(self, session: AsyncSession) -> list[AttemptCounter]:
        return [
            await _lock_counter(session, action=action, subject=subject)
            for action, subject in self._keys
        ]

    @property
    def _keys(self) -> list[tuple[CountedAction, str]]:
        # Always locked in this order, so that two attempts cannot deadlock
        return [
            (CountedAction.WRONG_PASSWORD_FOR_EMAIL, self.email),
            (CountedAction.WRONG_PASSWORD_FROM_IP, self.client_ip),
        ]


async def clear_wrong_passwords(session: AsyncSession, *, email: str) -> None:
    """End the block and the count for the email. The count for the IP goes on."""
    await session.execute(
        delete(AttemptCounter).where(
            _is_counter_of(CountedAction.WRONG_PASSWORD_FOR_EMAIL, email)
        )
    )
