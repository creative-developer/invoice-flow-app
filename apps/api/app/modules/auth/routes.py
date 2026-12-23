from typing import Any

from fastapi import APIRouter, BackgroundTasks, HTTPException, Response, status
from fastapi.concurrency import run_in_threadpool

from app.core.clock import Now
from app.core.db import SessionDep
from app.core.email import send_email
from app.core.errors import InvalidRequest, NotSignedIn, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import security, service
from app.modules.auth.cookies import set_session_cookies
from app.modules.auth.deps import CurrentUser, RefreshTokenCookie, SignedInPersonId
from app.modules.auth.emails import generate_reset_password_email
from app.modules.auth.limits import TooManyAttempts
from app.modules.auth.links import LinkExpired
from app.modules.auth.schemas import (
    ConfirmEmailForm,
    Message,
    NewPassword,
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


REFUSALS = describe_refusals(ForeignOrigin, InvalidRequest)

session_router = APIRouter(prefix="/auth", tags=["auth"], responses=REFUSALS)
# The template's routes, until later tickets replace them
login_router = APIRouter(tags=["login"], responses=REFUSALS)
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


@login_router.post("/password-recovery/{email}")
async def recover_password(email: str, session: SessionDep) -> Message:
    """
    Password Recovery
    """
    user = await service.get_user_by_email(session=session, email=email)

    # Always return the same response to prevent email enumeration attacks
    # Only send email if user actually exists
    if user:
        password_reset_token = security.generate_password_reset_token(email=email)
        email_data = generate_reset_password_email(
            email_to=user.email, email=email, token=password_reset_token
        )
        await run_in_threadpool(send_email, email_data)
    return Message(
        message="If that email is registered, we sent a password recovery link"
    )


@login_router.post("/reset-password/")
async def reset_password(session: SessionDep, body: NewPassword) -> Message:
    """
    Reset password
    """
    email = security.verify_password_reset_token(token=body.token)
    if not email:
        raise HTTPException(status_code=400, detail="Invalid token")
    user = await service.get_user_by_email(session=session, email=email)
    if not user:
        # Don't reveal that the user doesn't exist - use same error as invalid token
        raise HTTPException(status_code=400, detail="Invalid token")
    await service.set_password(user=user, password=body.new_password)
    await session.commit()
    return Message(message="Password updated successfully")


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
router.include_router(login_router)
router.include_router(users_router)
