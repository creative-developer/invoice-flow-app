"""Signing up creates a person in `auth` and their workspace in `workspaces`."""

from typing import Annotated

from fastapi import APIRouter, Response, status
from pydantic import BaseModel, EmailStr, Field, StringConstraints

from app.core.clock import Now
from app.core.db import SessionDep
from app.core.errors import InvalidRequest, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import public as auth
from app.modules.workspaces import public as workspaces
from app.use_cases.current_person import CurrentPerson, get_current_person

router = APIRouter(prefix="/auth", tags=["auth"])


# Control characters have no place in a name, and PostgreSQL cannot store NUL
PersonName = Annotated[
    str,
    StringConstraints(
        strip_whitespace=True,
        min_length=1,
        max_length=255,
        pattern=r"^[^\x00-\x1f\x7f]*$",
    ),
]


class SignUpForm(BaseModel):
    name: PersonName
    email: EmailStr
    password: str = Field(
        description="8 to 128 characters, and not one of the most common passwords"
    )


@router.post(
    "/sign-up",
    status_code=status.HTTP_201_CREATED,
    responses=describe_refusals(
        ForeignOrigin, auth.EmailTaken, InvalidRequest, *auth.PASSWORD_REFUSALS
    ),
)
async def sign_up(
    session: SessionDep, form: SignUpForm, response: Response, now: Now
) -> CurrentPerson:
    """
    Create a person with their own workspace and sign them in.

    The session is in the `access_token` and `refresh_token` cookies.
    """
    person_id = await auth.create_person(
        session, name=form.name, email=form.email, password=form.password, now=now
    )
    await workspaces.create_first_workspace(
        session, owner_id=person_id, owner_name=form.name, now=now
    )
    tokens = await auth.start_session(session, person_id=person_id, now=now)
    person = await get_current_person(session, person_id)
    await session.commit()
    auth.set_session_cookies(response, tokens)
    return person
