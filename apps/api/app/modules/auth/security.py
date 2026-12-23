import hashlib
import secrets
import uuid
from dataclasses import dataclass
from datetime import datetime, timedelta

import jwt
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
    except InvalidTokenError, ValueError:
        return None
    return signed_in if now.timestamp() < expires_at else None


def create_random_token() -> str:
    """For a refresh token or an emailed link. Store only its hash."""
    return secrets.token_urlsafe(32)


def hash_random_token(token: str) -> str:
    # The token is long and random, so a fast hash is enough
    return hashlib.sha256(token.encode()).hexdigest()


def verify_password(
    plain_password: str, hashed_password: str
) -> tuple[bool, str | None]:
    return password_hash.verify_and_update(plain_password, hashed_password)


def get_password_hash(password: str) -> str:
    return password_hash.hash(password)
