"""What the module does with people and passwords. The caller commits.

Hashing a password is slow, and requests that hold a database connection meanwhile soon
take all of them. So a route that needs it goes in three steps:

1. `start_...` refuses what it can without hashing, and changes nothing.
2. The route closes the session, which gives the connection back, and then calls
   `hash_password` or `check_password`. The session takes a connection again by itself.
3. The function that makes the change looks at everything again, under a lock.
"""

import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

from fastapi import status
from sqlalchemy import delete, exists, func, select, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.email import EmailData
from app.core.errors import ErrorCode, NotSignedIn, SavedRefusal
from app.modules.auth.email_domains import check_email_domain
from app.modules.auth.emails import (
    generate_confirm_email_email,
    generate_reset_password_email,
)
from app.modules.auth.limits import (
    PasswordAttempt,
    TooManyAttempts,
    clear_wrong_passwords,
    count_attempt,
    refuse_if_over_limit,
)
from app.modules.auth.links import (
    LinkForAnotherAccount,
    cancel_link,
    create_link,
    find_link_person,
    use_link,
)
from app.modules.auth.models import (
    CountedAction,
    LinkKind,
    RefreshToken,
    User,
    UserSession,
)
from app.modules.auth.passwords import check_new_password
from app.modules.auth.security import (
    SignedIn,
    create_access_token,
    create_random_token,
    get_password_hash,
    hash_random_token,
    run_hashing,
    verify_password,
)

SESSION_LIFETIME = timedelta(days=1)
REMEMBERED_SESSION_LIFETIME = timedelta(days=30)
# Two tabs may send the same token at once, and only one of them can be first
REPLACED_TOKEN_GRACE = timedelta(seconds=10)


class EmailTaken(SavedRefusal):
    # Saved, because the attempt to sign up counts
    status_code = status.HTTP_409_CONFLICT
    code = ErrorCode.EMAIL_TAKEN
    message = "Someone has already signed up with this email"


class WrongEmailOrPassword(SavedRefusal):
    # Saved, because the wrong password counts
    # One answer for both, so that it does not reveal who has signed up
    status_code = status.HTTP_401_UNAUTHORIZED
    code = ErrorCode.WRONG_EMAIL_OR_PASSWORD
    message = "The email or the password is wrong"


class WrongCurrentPassword(SavedRefusal):
    # Saved, because the wrong password counts
    status_code = status.HTTP_400_BAD_REQUEST
    code = ErrorCode.WRONG_CURRENT_PASSWORD
    message = "The current password is wrong"


class ReplayedToken(SavedRefusal, NotSignedIn):
    """Saved, because the replay ends the session. The answer is `NotSignedIn`'s."""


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


@dataclass(frozen=True)
class PasswordCheck:
    """What `check_password` needs, read before the session is closed."""

    attempt: PasswordAttempt
    # None if nobody has signed up with the email
    person_id: uuid.UUID | None
    hashed_password: str


@dataclass(frozen=True)
class CheckedPassword:
    check: PasswordCheck
    is_right: bool
    # Set if the password should be saved with newer hashing settings
    updated_hash: str | None


async def hash_password(password: str) -> str:
    """Slow. Close the session first."""
    return await run_hashing(get_password_hash, password)


async def check_password(check: PasswordCheck, password: str) -> CheckedPassword:
    """Slow. Close the session first."""
    is_right, updated_hash = await run_hashing(
        verify_password, password, check.hashed_password
    )
    return CheckedPassword(check=check, is_right=is_right, updated_hash=updated_hash)


async def start_sign_up(
    session: AsyncSession, *, password: str, client_ip: str, now: datetime
) -> None:
    check_new_password(password)
    await refuse_if_over_limit(
        session, action=CountedAction.SIGN_UP, subject=client_ip, now=now
    )


async def create_person(
    session: AsyncSession,
    *,
    name: str,
    email: str,
    hashed_password: str,
    client_ip: str,
    now: datetime,
) -> uuid.UUID:
    """After `start_sign_up`. Create a person, or refuse and leave only the attempt
    counted."""
    await count_attempt(
        session, action=CountedAction.SIGN_UP, subject=client_ip, now=now
    )
    check_email_domain(email)
    # The unique index decides, so of two simultaneous sign-ups one is refused
    person_id: uuid.UUID | None = await session.scalar(
        insert(User)
        .values(
            email=email,
            full_name=name,
            hashed_password=hashed_password,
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
        subject=person.email,
        now=now,
    )
    token = await create_link(
        session, kind=LinkKind.CONFIRM_EMAIL, person_id=person_id, now=now
    )
    return generate_confirm_email_email(email_to=person.email, token=token)


async def confirm_email(
    session: AsyncSession, *, person_id: uuid.UUID, token: str, now: datetime
) -> None:
    """Confirm the email of the signed-in person, if the link was sent to them."""
    # Before the link is used, so that it goes on working for its holder
    link_person_id = await find_link_person(
        session, kind=LinkKind.CONFIRM_EMAIL, token=token, now=now
    )
    if link_person_id != person_id:
        raise LinkForAnotherAccount
    await use_link(session, kind=LinkKind.CONFIRM_EMAIL, token=token, now=now)
    # A confirmed person can use another link, and the first date stays
    await session.execute(
        update(User)
        .where(User.id == person_id)
        .values(email_confirmed_at=func.coalesce(User.email_confirmed_at, now))
    )


async def create_reset_message(
    session: AsyncSession, *, email: str, client_ip: str, now: datetime
) -> EmailData | None:
    """
    Count the message and create its link. Send the message after the commit.

    None if nobody has signed up with the email or it is over a limit. Commit then
    too, because the request counts for the IP. Do not let the person asking notice
    the difference, even by the time this takes.
    """
    try:
        await count_attempt(
            session,
            action=CountedAction.RESET_REQUEST_FROM_IP,
            subject=client_ip,
            now=now,
        )
    except TooManyAttempts:
        return None
    user = await get_user_by_email(session=session, email=email)
    if not user:
        return None
    try:
        await count_attempt(
            session,
            action=CountedAction.RESET_MESSAGE,
            subject=user.email,
            now=now,
        )
    except TooManyAttempts:
        return None
    token = await create_link(
        session, kind=LinkKind.RESET_PASSWORD, person_id=user.id, now=now
    )
    return generate_reset_password_email(email_to=user.email, token=token)


async def start_password_reset(
    session: AsyncSession, *, token: str, new_password: str, now: datetime
) -> None:
    # Before the link is used, so that a refused password leaves it working
    check_new_password(new_password)
    await find_link_person(session, kind=LinkKind.RESET_PASSWORD, token=token, now=now)


async def reset_password(
    session: AsyncSession, *, token: str, hashed_password: str, now: datetime
) -> None:
    """After `start_password_reset`."""
    person_id = await find_link_person(
        session, kind=LinkKind.RESET_PASSWORD, token=token, now=now
    )
    user = await session.get_one(User, person_id)
    # The count, then the person, then the link: a sign-in and a password change lock
    # them in this order too, and in another order two of them could deadlock
    await clear_wrong_passwords(session, email=user.email)
    await session.refresh(user, with_for_update=True)
    # Refused if the link was used or cancelled while this request waited
    await use_link(session, kind=LinkKind.RESET_PASSWORD, token=token, now=now)
    await session.execute(
        update(User)
        .where(User.id == person_id)
        .values(
            hashed_password=hashed_password,
            # The link came by email, so it proves the same as a confirmation link
            email_confirmed_at=func.coalesce(User.email_confirmed_at, now),
        )
    )
    # After the password: authenticate() locks the person and looks at the password
    # again, so a sign-in with the old one is either saved by now or refused
    await end_all_sessions(session, person_id=person_id)


async def start_session(
    session: AsyncSession,
    *,
    person_id: uuid.UUID,
    now: datetime,
    remember_me: bool = False,
) -> SessionTokens:
    lifetime = REMEMBERED_SESSION_LIFETIME if remember_me else SESSION_LIFETIME
    user_session = UserSession(
        person_id=person_id, created_at=now, expires_at=now + lifetime
    )
    session.add(user_session)
    await session.flush()
    return await _issue_tokens(session, user_session, now=now)


async def refresh_session(
    session: AsyncSession, *, refresh_token: str, now: datetime
) -> SessionTokens:
    """
    New tokens for the session.

    A replaced token works until one issued for it is used, because the answer with
    the new one may be lost. Replaying it after that ends the session, except within
    `REPLACED_TOKEN_GRACE` of its first use.
    """
    token_hash = hash_random_token(refresh_token)
    # The lock makes simultaneous requests of one session take turns
    user_session = await session.scalar(
        select(UserSession)
        .join(RefreshToken, RefreshToken.session_id == UserSession.id)
        .where(RefreshToken.token_hash == token_hash)
        .with_for_update(of=UserSession)
    )
    if not user_session or now >= user_session.expires_at:
        raise NotSignedIn
    # Read only under the lock, to see what the previous request did to the token
    token = await session.get_one(RefreshToken, token_hash)
    if token.replaced_at is None:
        token.replaced_at = now
    elif now - token.replaced_at > REPLACED_TOKEN_GRACE and await _is_replacement_used(
        session, token
    ):
        await session.delete(user_session)
        raise ReplayedToken
    return await _issue_tokens(session, user_session, now=now, issued_for=token_hash)


async def _is_replacement_used(session: AsyncSession, token: RefreshToken) -> bool:
    is_used = await session.scalar(
        select(
            exists().where(
                RefreshToken.issued_for == token.token_hash,
                RefreshToken.replaced_at.is_not(None),
            )
        )
    )
    return bool(is_used)


async def end_session(session: AsyncSession, *, refresh_token: str) -> None:
    """End the session the token belongs to, if there is still one."""
    await session.execute(
        delete(UserSession).where(
            UserSession.id == RefreshToken.session_id,
            RefreshToken.token_hash == hash_random_token(refresh_token),
        )
    )


async def end_all_sessions(session: AsyncSession, *, person_id: uuid.UUID) -> None:
    await session.execute(delete(UserSession).where(UserSession.person_id == person_id))


async def end_other_sessions(
    session: AsyncSession, *, person_id: uuid.UUID, session_id: uuid.UUID
) -> None:
    """End every session of the person except this one, which must not have ended."""
    # The lock makes devices that sign each other out take turns: the first one stays
    await session.execute(select(User.id).where(User.id == person_id).with_for_update())
    # An access token outlives its session, so a lost device could end the others
    is_going_on = await session.scalar(
        select(
            exists().where(
                UserSession.id == session_id, UserSession.person_id == person_id
            )
        )
    )
    if not is_going_on:
        raise NotSignedIn
    await session.execute(
        delete(UserSession).where(
            UserSession.person_id == person_id, UserSession.id != session_id
        )
    )


async def _issue_tokens(
    session: AsyncSession,
    user_session: UserSession,
    *,
    now: datetime,
    issued_for: str | None = None,
) -> SessionTokens:
    refresh_token = create_random_token()
    session.add(
        RefreshToken(
            token_hash=hash_random_token(refresh_token),
            session_id=user_session.id,
            issued_for=issued_for,
        )
    )
    await session.flush()
    return SessionTokens(
        access_token=create_access_token(
            SignedIn(person_id=user_session.person_id, session_id=user_session.id),
            now=now,
        ),
        refresh_token=refresh_token,
        refresh_token_lifetime=user_session.expires_at - now,
    )


def change_name(user: User, *, name: str) -> None:
    user.full_name = name


async def start_password_change(
    session: AsyncSession,
    *,
    user: User,
    new_password: str,
    client_ip: str,
    now: datetime,
) -> PasswordCheck:
    check_new_password(new_password)
    attempt = PasswordAttempt(email=user.email, client_ip=client_ip)
    await attempt.refuse_if_over_limit(session, now)
    return PasswordCheck(
        attempt=attempt, person_id=user.id, hashed_password=user.hashed_password
    )


async def change_password(
    session: AsyncSession,
    *,
    checked: CheckedPassword,
    hashed_password: str,
    now: datetime,
) -> None:
    """After `start_password_change`. Set the new password and cancel the reset link.
    Every session goes on."""
    user = await _get_checked_person(session, checked, now=now)
    if not user:
        raise WrongCurrentPassword
    user.hashed_password = hashed_password
    # Otherwise whoever reads the person's mail could undo the change
    await cancel_link(session, kind=LinkKind.RESET_PASSWORD, person_id=user.id)


async def get_user_by_email(*, session: AsyncSession, email: str) -> User | None:
    statement = select(User).where(func.lower(User.email) == func.lower(email))
    return await session.scalar(statement)


# Dummy hash to use for timing attack prevention when user is not found
# This is an Argon2 hash of a random password, used to ensure constant-time comparison
DUMMY_HASH = "$argon2id$v=19$m=65536,t=3,p=4$MjQyZWE1MzBjYjJlZTI0Yw$YTU4NGM5ZTZmYjE2NzZlZjY0ZWY3ZGRkY2U2OWFjNjk"


async def start_sign_in(
    session: AsyncSession, *, email: str, client_ip: str, now: datetime
) -> PasswordCheck:
    user = await get_user_by_email(session=session, email=email)
    attempt = PasswordAttempt(email=email, client_ip=client_ip)
    await attempt.refuse_if_over_limit(session, now)
    # Prevent timing attacks by running password verification even when user doesn't exist
    # This ensures the response time is similar whether or not the email exists
    return PasswordCheck(
        attempt=attempt,
        person_id=user.id if user else None,
        hashed_password=user.hashed_password if user else DUMMY_HASH,
    )


async def authenticate(
    session: AsyncSession, *, checked: CheckedPassword, now: datetime
) -> uuid.UUID:
    """After `start_sign_in`. The id of the person with this email and password."""
    user = await _get_checked_person(session, checked, now=now)
    if not user:
        raise WrongEmailOrPassword
    await clear_wrong_passwords(session, email=checked.check.attempt.email)
    return user.id


async def _get_checked_person(
    session: AsyncSession, checked: CheckedPassword, *, now: datetime
) -> User | None:
    """
    The person, locked until the commit, or None if the password is wrong.

    A wrong one is counted, so answer it with a `SavedRefusal`.
    """
    check = checked.check
    await check.attempt.lock(session, now)
    if check.person_id and checked.is_right:
        # The check is slow, and the password may have been changed meanwhile. The lock
        # lasts until the commit, so a reset made after it ends the new session too.
        user = await session.get(
            User, check.person_id, with_for_update=True, populate_existing=True
        )
        if user and user.hashed_password == check.hashed_password:
            if checked.updated_hash:
                user.hashed_password = checked.updated_hash
            return user
    await check.attempt.count_as_wrong(session, now)
    return None
