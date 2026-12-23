from fastapi import APIRouter, BackgroundTasks, HTTPException, Response, status
from fastapi.concurrency import run_in_threadpool

from app.core.clock import Now
from app.core.db import SessionDep
from app.core.email import send_email
from app.core.errors import InvalidRequest, NotSignedIn, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import security, service
from app.modules.auth.cookies import clear_session_cookies, set_session_cookies
from app.modules.auth.deps import (
    CurrentSignIn,
    CurrentUser,
    RefreshTokenCookie,
    SignedInPersonId,
)
from app.modules.auth.emails import generate_reset_password_email
from app.modules.auth.limits import TooManyAttempts
from app.modules.auth.links import LinkExpired
from app.modules.auth.passwords import PASSWORD_REFUSALS
from app.modules.auth.schemas import (
    ChangePasswordForm,
    ConfirmEmailForm,
    Message,
    NewPassword,
    SignInForm,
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


@session_router.post("/sign-out", status_code=status.HTTP_204_NO_CONTENT)
async def sign_out(
    session: SessionDep, refresh_token: RefreshTokenCookie, response: Response
) -> None:
    """
    End the current session and clear its cookies.

    Only the refresh token is needed. Without one, or if the session has already
    ended, the cookies are cleared all the same.
    """
    if refresh_token:
        await service.end_session(session, refresh_token=refresh_token)
        await session.commit()
    clear_session_cookies(response)


@session_router.post(
    "/sign-out-on-all-devices",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(NotSignedIn),
)
async def sign_out_on_all_devices(
    session: SessionDep, person_id: SignedInPersonId, response: Response
) -> None:
    """
    End every session of the person and clear this device's cookies.

    Another device can keep working until its access token expires, up to 10 minutes.
    """
    await service.end_all_sessions(session, person_id=person_id)
    await session.commit()
    clear_session_cookies(response)


@session_router.post(
    "/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(
        NotSignedIn, service.WrongCurrentPassword, InvalidRequest, *PASSWORD_REFUSALS
    ),
)
async def change_password(
    session: SessionDep,
    form: ChangePasswordForm,
    signed_in: CurrentSignIn,
    user: CurrentUser,
) -> None:
    """
    Change the password and end every other session. This one goes on.

    Another device can keep working until its access token expires, up to 10 minutes.
    """
    await service.change_password(
        session,
        user=user,
        session_id=signed_in.session_id,
        current_password=form.current_password,
        new_password=form.new_password,
    )
    await session.commit()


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


router = APIRouter()
router.include_router(session_router)
router.include_router(confirmation_router)
router.include_router(login_router)
