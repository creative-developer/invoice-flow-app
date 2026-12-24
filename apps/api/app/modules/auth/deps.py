import uuid
from typing import Annotated

from fastapi import Depends
from fastapi.security import APIKeyCookie

from app.core.clock import Now
from app.core.db import SessionDep
from app.core.errors import NotSignedIn
from app.modules.auth.cookies import ACCESS_COOKIE, REFRESH_COOKIE
from app.modules.auth.models import User
from app.modules.auth.security import SignedIn, read_access_token

access_cookie = APIKeyCookie(
    name=ACCESS_COOKIE, scheme_name="AccessCookie", auto_error=False
)
refresh_cookie = APIKeyCookie(
    name=REFRESH_COOKIE, scheme_name="RefreshCookie", auto_error=False
)

# None if the browser sent no refresh token
RefreshTokenCookie = Annotated[str | None, Depends(refresh_cookie)]


async def get_signed_in(
    token: Annotated[str | None, Depends(access_cookie)], now: Now
) -> SignedIn:
    signed_in = read_access_token(token, now=now) if token else None
    if not signed_in:
        raise NotSignedIn
    return signed_in


CurrentSignIn = Annotated[SignedIn, Depends(get_signed_in)]


async def get_signed_in_person_id(signed_in: CurrentSignIn) -> uuid.UUID:
    return signed_in.person_id


SignedInPersonId = Annotated[uuid.UUID, Depends(get_signed_in_person_id)]


async def get_current_user(session: SessionDep, person_id: SignedInPersonId) -> User:
    user = await session.get(User, person_id)
    if not user:
        raise NotSignedIn
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
