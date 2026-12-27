import hashlib
import secrets
import uuid
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt
from anyio import CapacityLimiter, to_thread
from jwt.exceptions import InvalidTokenError
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from pwdlib.hashers.bcrypt import BcryptHasher

from app.core.config import settings

password_hash = PasswordHash(
    (
        Argon2Hasher(),
        BcryptHasher(),
    )
)

# One hash takes 64 MB and several processor cores for a moment. Without a limit, a
# burst of sign-ins could use up the memory. The others wait for their turn.
_hashing_limiter = CapacityLimiter(4)

ALGORITHM = "HS256"


ACCESS_TOKEN_LIFETIME = timedelta(minutes=10)


@dataclass(frozen=True)
class SignedIn:
    """Who an access token was issued to, and in which session."""

    person_id: uuid.UUID
    session_id: uuid.UUID


def create_access_token(signed_in: SignedIn, *, now: datetime) -> str:
    return jwt.encode(
        {
            "exp": now + ACCESS_TOKEN_LIFETIME,
            "sub": str(signed_in.person_id),
            "sid": str(signed_in.session_id),
        },
        settings.SECRET_KEY,
        algorithm=ALGORITHM,
    )


def read_access_token(token: str, *, now: datetime) -> SignedIn | None:
    """What the token says, or None if it is not valid any more."""
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[ALGORITHM],
            # PyJWT reads the system clock, so the expiry is compared below
            options={"require": ["exp", "sub", "sid"], "verify_exp": False},
        )
        signed_in = SignedIn(
            person_id=uuid.UUID(payload["sub"]), session_id=uuid.UUID(payload["sid"])
        )
        expires_at = int(payload["exp"])
    except InvalidTokenError, ValueError, TypeError, OverflowError:
        return None
    return signed_in if now.timestamp() < expires_at else None


def create_random_token() -> str:
    """For a refresh token or an emailed link. Store only its hash."""
    return secrets.token_urlsafe(32)


def hash_random_token(token: str) -> str:
    # The token is long and random, so a fast hash is enough
    return hashlib.sha256(token.encode()).hexdigest()


async def run_hashing[*Args, Result](
    function: Callable[[*Args], Result], *args: *Args
) -> Result:
    """Run one of the slow functions below in a thread, a few at a time.

    On the event loop it would hold up every other request. Hold no database
    connection meanwhile, or a burst of these would leave none for the others.
    """
    return await to_thread.run_sync(function, *args, limiter=_hashing_limiter)


def verify_password(
    plain_password: str, hashed_password: str
) -> tuple[bool, str | None]:
    return password_hash.verify_and_update(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return password_hash.hash(password)
