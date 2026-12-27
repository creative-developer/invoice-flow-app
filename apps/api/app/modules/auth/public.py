"""The only file of this module that other code may import (ADR 0001, rule 1)."""

from app.modules.auth.cookies import set_session_cookies
from app.modules.auth.deps import SignedInPersonId
from app.modules.auth.email_domains import DisposableEmail
from app.modules.auth.limits import TooManyAttempts
from app.modules.auth.passwords import PASSWORD_REFUSALS
from app.modules.auth.routes import router
from app.modules.auth.schemas import NewPasswordText, PersonName
from app.modules.auth.service import (
    EmailTaken,
    create_confirmation_message,
    create_person,
    get_person,
    hash_password,
    start_session,
    start_sign_up,
)

__all__ = [
    "PASSWORD_REFUSALS",
    "DisposableEmail",
    "EmailTaken",
    "NewPasswordText",
    "PersonName",
    "SignedInPersonId",
    "TooManyAttempts",
    "create_confirmation_message",
    "create_person",
    "get_person",
    "hash_password",
    "router",
    "set_session_cookies",
    "start_session",
    "start_sign_up",
]
