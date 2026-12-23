import uuid
from typing import Annotated

from fastapi import Depends, HTTPException, status
from fastapi.security import APIKeyCookie, OAuth2PasswordBearer

from app.core.clock import Now
from app.core.config import settings
from app.core.db import SessionDep
from app.core.errors import NotSignedIn
from app.modules.auth.cookies import ACCESS_COOKIE
from app.modules.auth.models import User
from app.modules.auth.security import read_access_token

access_cookie = APIKeyCookie(name=ACCESS_COOKIE, auto_error=False)


async def get_signed_in_person_id(
    token: Annotated[str | None, Depends(access_cookie)], now: Now
) -> uuid.UUID:
    person_id = read_access_token(token, now=now) if token else None
    if not person_id:
        raise NotSignedIn
    return person_id


SignedInPersonId = Annotated[uuid.UUID, Depends(get_signed_in_person_id)]


# The template's sign-in, which sends the token in a header. It goes away
# together with the endpoints that still use it.
reusable_oauth2 = OAuth2PasswordBearer(
    tokenUrl=f"{settings.API_V1_STR}/login/access-token"
)

TokenDep = Annotated[str, Depends(reusable_oauth2)]


async def get_current_user(session: SessionDep, token: TokenDep, now: Now) -> User:
    person_id = read_access_token(token, now=now)
    if not person_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Could not validate credentials",
        )
    user = await session.get(User, person_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
