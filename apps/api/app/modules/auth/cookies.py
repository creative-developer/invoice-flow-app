from datetime import timedelta

from fastapi import Response

from app.modules.auth.security import ACCESS_TOKEN_LIFETIME
from app.modules.auth.service import SessionTokens

ACCESS_COOKIE = "access_token"
REFRESH_COOKIE = "refresh_token"


def set_session_cookies(response: Response, tokens: SessionTokens) -> None:
    _set_cookie(response, ACCESS_COOKIE, tokens.access_token, ACCESS_TOKEN_LIFETIME)
    _set_cookie(
        response, REFRESH_COOKIE, tokens.refresh_token, tokens.refresh_token_lifetime
    )


def clear_session_cookies(response: Response) -> None:
    for name in (ACCESS_COOKIE, REFRESH_COOKIE):
        _set_cookie(response, name, "", timedelta(0))


def _set_cookie(response: Response, name: str, value: str, lifetime: timedelta) -> None:
    response.set_cookie(
        name,
        value,
        max_age=int(lifetime.total_seconds()),
        httponly=True,
        secure=True,
        samesite="lax",
    )
