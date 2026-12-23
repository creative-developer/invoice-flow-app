"""Limits on repeated actions, counted in PostgreSQL. The caller commits."""

import logging
from dataclasses import dataclass
from datetime import datetime, timedelta
from math import ceil

from fastapi import status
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
    CountedAction.SIGN_UP: (Limit(attempts=10, window=timedelta(hours=1)),),
}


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

    `subject` is whose attempts are counted, such as an email in lower case
    or an IP.
    """
    # The update changes nothing, but it locks the row until the transaction ends.
    # Parallel attempts wait here and then see this one.
    counter = (
        await session.scalars(
            insert(AttemptCounter)
            .values(action=action, subject=subject, attempted_at=[])
            .on_conflict_do_update(
                index_elements=[AttemptCounter.action, AttemptCounter.subject],
                set_={"subject": subject},
            )
            .returning(AttemptCounter),
            execution_options={"populate_existing": True},
        )
    ).one()

    waits = []
    for limit in LIMITS[action]:
        recent = [at for at in counter.attempted_at if at > now - limit.window]
        if len(recent) >= limit.attempts:
            # Allowed again when the oldest of the last `attempts` leaves the window
            waits.append(recent[-limit.attempts] + limit.window - now)
    if waits:
        raise TooManyAttempts(retry_after=max(waits))

    longest_window = max(limit.window for limit in LIMITS[action])
    # Sorted, because a request that waited for the lock may have started earlier
    counter.attempted_at = sorted(
        [*(at for at in counter.attempted_at if at > now - longest_window), now]
    )
    await session.flush()


async def count_attempt_from_ip(
    session: AsyncSession, *, action: CountedAction, client_ip: str, now: datetime
) -> None:
    """`count_attempt` for a limit on one IP, which logs the address it refuses."""
    try:
        await count_attempt(session, action=action, subject=client_ip, now=now)
    except TooManyAttempts:
        # Shows whether the real address is counted, or the hosting proxy's
        logger.warning("Limit on %s reached by IP %s", action, client_ip)
        raise
