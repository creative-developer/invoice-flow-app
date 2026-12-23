import hashlib
import secrets
import uuid
from datetime import UTC, datetime, timedelta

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


def create_access_token(person_id: uuid.UUID, *, now: datetime) -> str:
    return jwt.encode(
        {"exp": now + ACCESS_TOKEN_LIFETIME, "sub": str(person_id)},
        settings.SECRET_KEY,
        algorithm=ALGORITHM,
    )


def read_access_token(token: str, *, now: datetime) -> uuid.UUID | None:
    """The person the token was issued to, or None if it is not valid any more."""
    try:
        payload = jwt.decode(
            token,
            settings.SECRET_KEY,
            algorithms=[ALGORITHM],
            # PyJWT reads the system clock, so the expiry is compared below
            options={"require": ["exp", "sub"], "verify_exp": False},
        )
        # A password reset token has an email here, so it does not pass
        person_id = uuid.UUID(payload["sub"])
        expires_at = int(payload["exp"])
    except InvalidTokenError, ValueError:
        return None
    return person_id if now.timestamp() < expires_at else None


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


def generate_password_reset_token(email: str) -> str:
    now = datetime.now(UTC)
    expires = now + timedelta(hours=settings.EMAIL_RESET_TOKEN_EXPIRE_HOURS)
    return jwt.encode(
        {"exp": expires.timestamp(), "nbf": now, "sub": email},
        settings.SECRET_KEY,
        algorithm=ALGORITHM,
    )


def verify_password_reset_token(token: str) -> str | None:
    try:
        decoded_token = jwt.decode(token, settings.SECRET_KEY, algorithms=[ALGORITHM])
        return str(decoded_token["sub"])
    except InvalidTokenError:
        return None
