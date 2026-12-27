"""Signing up creates a person in `auth` and their workspace in `workspaces`."""

from fastapi import APIRouter, BackgroundTasks, Response, status
from pydantic import BaseModel, EmailStr

from app.core.client_ip import ClientIp
from app.core.clock import Now
from app.core.db import SessionDep
from app.core.email import send_email
from app.core.errors import InvalidRequest, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import public as auth
from app.modules.workspaces import public as workspaces
from app.use_cases.current_person import CurrentPerson, get_current_person

router = APIRouter(prefix="/auth", tags=["auth"])


class SignUpForm(BaseModel):
    name: auth.PersonName
    email: EmailStr
    password: auth.NewPasswordText


@router.post(
    "/sign-up",
    status_code=status.HTTP_201_CREATED,
    responses=describe_refusals(
        ForeignOrigin,
        auth.EmailTaken,
        InvalidRequest,
        *auth.PASSWORD_REFUSALS,
        auth.DisposableEmail,
        auth.TooManyAttempts,
    ),
)
async def sign_up(
    session: SessionDep,
    form: SignUpForm,
    response: Response,
    background_tasks: BackgroundTasks,
    client_ip: ClientIp,
    now: Now,
) -> CurrentPerson:
    """
    Create a person with their own workspace and sign them in.

    A message with a link to confirm the email is sent to them.

    The session is in the `access_token` and `refresh_token` cookies.
    """
    await auth.start_sign_up(
        session, password=form.password, client_ip=client_ip, now=now
    )
    # Gives the connection back while the slow hashing runs
    await session.close()
    hashed_password = await auth.hash_password(form.password)
    person_id = await auth.create_person(
        session,
        name=form.name,
        email=form.email,
        hashed_password=hashed_password,
        client_ip=client_ip,
        now=now,
    )
    await workspaces.create_first_workspace(
        session, owner_id=person_id, owner_name=form.name, now=now
    )
    tokens = await auth.start_session(session, person_id=person_id, now=now)
    confirmation_message = await auth.create_confirmation_message(
        session, person_id=person_id, now=now
    )
    person = await get_current_person(session, person_id)
    await session.commit()
    auth.set_session_cookies(response, tokens)
    background_tasks.add_task(send_email, confirmation_message)
    return person
