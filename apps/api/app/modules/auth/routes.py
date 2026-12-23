from datetime import datetime
from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.clock import Now
from app.core.db import SessionDep
from app.core.email import send_email
from app.core.errors import InvalidRequest, NotSignedIn, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import security, service
from app.modules.auth.cookies import set_session_cookies
from app.modules.auth.deps import CurrentUser, RefreshTokenCookie, SignedInPersonId
from app.modules.auth.limits import TooManyAttempts
from app.modules.auth.links import LinkExpired
from app.modules.auth.passwords import PASSWORD_REFUSALS
from app.modules.auth.schemas import (
    ConfirmEmailForm,
    Message,
    RequestPasswordResetForm,
    ResetPasswordForm,
    SignInForm,
    UpdatePassword,
)

confirmation_router = APIRouter(prefix="/auth", tags=["auth"])


@confirmation_router.post(
    "/confirm-email",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(ForeignOrigin, LinkExpired, InvalidRequest),
)
async def confirm_email(session: SessionDep, form: ConfirmEmailForm, now: Now) -> None:
    """
    Use up the link from the confirmation message.

    It works without a session and does not start one.
    """
    await service.confirm_email(session, token=form.token, now=now)
    await session.commit()


@confirmation_router.post(
    "/confirmation-message",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(NotSignedIn, ForeignOrigin, TooManyAttempts),
)
async def send_confirmation_message(
    session: SessionDep,
    person_id: SignedInPersonId,
    background_tasks: BackgroundTasks,
    now: Now,
) -> None:
    """
    Send the confirmation message again. The link from the previous one stops working.
    """
    message = await service.create_confirmation_message(
        session, person_id=person_id, now=now
    )
    await session.commit()
    background_tasks.add_task(send_email, message)


password_reset_router = APIRouter(prefix="/auth", tags=["auth"])


@password_reset_router.post(
    "/request-password-reset",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(ForeignOrigin, InvalidRequest),
)
async def request_password_reset(
    session: SessionDep,
    form: RequestPasswordResetForm,
    background_tasks: BackgroundTasks,
    now: Now,
) -> None:
    """
    Send a message with a link to set a new password. The link from the previous
    one stops working.

    The answer is always the same. It does not tell whether anyone has signed up
    with this email, or that no message was sent because of the limit: 1 a minute
    and 5 an hour.
    """
    # Everything that depends on the email happens after the answer is sent, so
    # the time to answer does not reveal whether the email is known either
    background_tasks.add_task(_send_reset_message, session, email=form.email, now=now)


async def _send_reset_message(
    session: AsyncSession, *, email: str, now: datetime
) -> None:
    message = await service.create_reset_message(session, email=email, now=now)
    if message:
        await session.commit()
        await run_in_threadpool(send_email, message)


@password_reset_router.post(
    "/reset-password",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(
        ForeignOrigin, LinkExpired, InvalidRequest, *PASSWORD_REFUSALS
    ),
)
async def reset_password(
    session: SessionDep, form: ResetPasswordForm, now: Now
) -> None:
    """
    Set a new password and use up the link from the reset message.

    It also confirms the email and ends every session of the person. It works
    without a session and does not start one.
    """
    await service.reset_password(
        session, token=form.token, new_password=form.new_password, now=now
    )
    await session.commit()


REFUSALS = describe_refusals(ForeignOrigin, InvalidRequest)

session_router = APIRouter(prefix="/auth", tags=["auth"], responses=REFUSALS)
# The template's route, until a later ticket replaces it
users_router = APIRouter(
    prefix="/users",
    tags=["users"],
    responses=REFUSALS | describe_refusals(NotSignedIn),
)


@session_router.post(
    "/sign-in",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(service.WrongEmailOrPassword),
)
async def sign_in(
    session: SessionDep, form: SignInForm, response: Response, now: Now
) -> None:
    """
    Sign in with an email and a password.

    The session is in the `access_token` and `refresh_token` cookies.
    """
    user = await service.authenticate(
        session=session, email=form.email, password=form.password
    )
    if not user:
        raise service.WrongEmailOrPassword
    tokens = await service.start_session(
        session, person_id=user.id, now=now, remember_me=form.remember_me
    )
    await session.commit()
    set_session_cookies(response, tokens)


@session_router.post(
    "/refresh",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(NotSignedIn),
)
async def refresh_session(
    session: SessionDep, refresh_token: RefreshTokenCookie, response: Response, now: Now
) -> None:
    """
    Renew the session: both cookies are replaced.

    A refresh token works once. Using it again later than 10 seconds after that
    ends the session.
    """
    if not refresh_token:
        raise NotSignedIn
    tokens = await service.refresh_session(
        session, refresh_token=refresh_token, now=now
    )
    # Before the refusal, because a replayed token has just ended the session
    await session.commit()
    if not tokens:
        raise NotSignedIn
    set_session_cookies(response, tokens)


@users_router.patch("/me/password", response_model=Message)
async def update_password_me(
    *, session: SessionDep, body: UpdatePassword, current_user: CurrentUser
) -> Any:
    """
    Update own password.
    """
    verified, _ = await run_in_threadpool(
        security.verify_password, body.current_password, current_user.hashed_password
    )
    if not verified:
        raise HTTPException(status_code=400, detail="Incorrect password")
    if body.current_password == body.new_password:
        raise HTTPException(
            status_code=400, detail="New password cannot be the same as the current one"
        )
    await service.set_password(user=current_user, password=body.new_password)
    await session.commit()
    return Message(message="Password updated successfully")


router = APIRouter()
router.include_router(session_router)
router.include_router(confirmation_router)
router.include_router(password_reset_router)
router.include_router(users_router)
