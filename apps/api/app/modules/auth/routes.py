from datetime import datetime

from fastapi import APIRouter, BackgroundTasks, Response, status
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.client_ip import ClientIp
from app.core.clock import Now
from app.core.db import SessionDep
from app.core.email import send_email
from app.core.errors import InvalidRequest, NotSignedIn, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import service
from app.modules.auth.cookies import clear_session_cookies, set_session_cookies
from app.modules.auth.deps import (
    CurrentSignIn,
    CurrentUser,
    RefreshTokenCookie,
    SignedInPersonId,
)
from app.modules.auth.limits import TooManyAttempts
from app.modules.auth.links import LinkExpired, LinkForAnotherAccount
from app.modules.auth.passwords import PASSWORD_REFUSALS
from app.modules.auth.schemas import (
    ChangeNameForm,
    ChangePasswordForm,
    ConfirmEmailForm,
    RequestPasswordResetForm,
    ResetPasswordForm,
    SignInForm,
)

confirmation_router = APIRouter(prefix="/auth", tags=["auth"])


@confirmation_router.post(
    "/confirm-email",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(
        NotSignedIn, ForeignOrigin, LinkForAnotherAccount, LinkExpired, InvalidRequest
    ),
)
async def confirm_email(
    session: SessionDep, form: ConfirmEmailForm, person_id: SignedInPersonId, now: Now
) -> None:
    """
    Use up the link from the confirmation message.

    Only the person it was sent to can use it, signed in on any device. After a
    refusal to a guest or to another person the link keeps working.
    """
    await service.confirm_email(session, person_id=person_id, token=form.token, now=now)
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
    client_ip: ClientIp,
    now: Now,
) -> None:
    """
    Send a message with a link to set a new password. The link from the previous
    one stops working.

    The answer is always the same. It does not tell whether anyone has signed up
    with this email, or that no message was sent because of a limit: 1 a minute and
    5 an hour for one email, 20 requests an hour from one IP.
    """
    # Everything that depends on the email happens after the answer is sent, so
    # the time to answer does not reveal whether the email is known either
    background_tasks.add_task(
        _send_reset_message, session, email=form.email, client_ip=client_ip, now=now
    )


async def _send_reset_message(
    session: AsyncSession, *, email: str, client_ip: str, now: datetime
) -> None:
    message = await service.create_reset_message(
        session, email=email, client_ip=client_ip, now=now
    )
    await session.commit()
    if message:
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

    It also confirms the email, ends every session of the person and clears the
    wrong passwords counted for the email, with any block. It works without a
    session and does not start one.
    """
    await service.start_password_reset(
        session, token=form.token, new_password=form.new_password, now=now
    )
    await session.close()
    hashed_password = await service.hash_password(form.new_password)
    await service.reset_password(
        session, token=form.token, hashed_password=hashed_password, now=now
    )
    await session.commit()


session_router = APIRouter(
    prefix="/auth", tags=["auth"], responses=describe_refusals(ForeignOrigin)
)


@session_router.post(
    "/sign-in",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(
        service.WrongEmailOrPassword, InvalidRequest, TooManyAttempts
    ),
)
async def sign_in(
    session: SessionDep,
    form: SignInForm,
    response: Response,
    client_ip: ClientIp,
    now: Now,
) -> None:
    """
    Sign in with an email and a password.

    10 wrong passwords in a row block the email for 1 hour, and each further 10 for
    24 hours. During a block even the correct password is refused. Resetting the
    password ends it. One IP can send 50 wrong passwords in 15 minutes.

    The session is in the `access_token` and `refresh_token` cookies.
    """
    check = await service.start_sign_in(
        session, email=form.email, client_ip=client_ip, now=now
    )
    await session.close()
    checked = await service.check_password(check, form.password)
    person_id = await service.authenticate(session, checked=checked, now=now)
    tokens = await service.start_session(
        session, person_id=person_id, now=now, remember_me=form.remember_me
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

    The previous refresh token keeps working until a token issued in exchange for
    it is used to refresh, so a lost answer does not sign the person out. Using it
    after that, and more than 10 seconds after its first use, ends the session.
    """
    if not refresh_token:
        raise NotSignedIn
    tokens = await service.refresh_session(
        session, refresh_token=refresh_token, now=now
    )
    await session.commit()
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
    "/sign-out-on-other-devices",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(NotSignedIn),
)
async def sign_out_on_other_devices(
    session: SessionDep, signed_in: CurrentSignIn
) -> None:
    """
    End every session of the person except the current one.

    Another device can keep working until its access token expires, up to 10 minutes.
    It is refused here, though, so it cannot end the session that signed it out.
    """
    await service.end_other_sessions(
        session, person_id=signed_in.person_id, session_id=signed_in.session_id
    )
    await session.commit()


@session_router.post(
    "/change-password",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(
        NotSignedIn,
        service.WrongCurrentPassword,
        InvalidRequest,
        *PASSWORD_REFUSALS,
        TooManyAttempts,
    ),
)
async def change_password(
    session: SessionDep,
    form: ChangePasswordForm,
    user: CurrentUser,
    client_ip: ClientIp,
    now: Now,
) -> None:
    """
    Change the password. A link to reset it that was sent before stops working.

    Every session goes on. To end the others, sign out on the other devices.

    A wrong current password counts towards the same limits as one at sign-in, and
    during a block even the correct one is refused.
    """
    check = await service.start_password_change(
        session,
        user=user,
        new_password=form.new_password,
        client_ip=client_ip,
        now=now,
    )
    await session.close()
    checked = await service.check_password(check, form.current_password)
    hashed_password = await service.hash_password(form.new_password)
    await service.change_password(
        session, checked=checked, hashed_password=hashed_password, now=now
    )
    await session.commit()


profile_router = APIRouter(prefix="/auth", tags=["auth"])


@profile_router.post(
    "/change-name",
    status_code=status.HTTP_204_NO_CONTENT,
    responses=describe_refusals(NotSignedIn, ForeignOrigin, InvalidRequest),
)
async def change_name(
    session: SessionDep, form: ChangeNameForm, user: CurrentUser
) -> None:
    """
    Change the name of the signed-in person. Their workspace keeps its name.
    """
    service.change_name(user, name=form.name)
    await session.commit()


router = APIRouter()
router.include_router(session_router)
router.include_router(confirmation_router)
router.include_router(password_reset_router)
router.include_router(profile_router)
