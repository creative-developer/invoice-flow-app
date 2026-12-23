from typing import Annotated, Any

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, status
from fastapi.concurrency import run_in_threadpool
from fastapi.security import OAuth2PasswordRequestForm

from app.core.clock import Now
from app.core.db import SessionDep
from app.core.email import send_email
from app.core.errors import InvalidRequest, NotSignedIn, describe_refusals
from app.core.origin import ForeignOrigin
from app.modules.auth import security, service
from app.modules.auth.deps import CurrentUser, SignedInPersonId
from app.modules.auth.emails import generate_reset_password_email
from app.modules.auth.limits import TooManyAttempts
from app.modules.auth.links import LinkExpired
from app.modules.auth.schemas import (
    ConfirmEmailForm,
    Message,
    NewPassword,
    Token,
    UpdatePassword,
    UserPublic,
)

auth_router = APIRouter(prefix="/auth", tags=["auth"])


@auth_router.post(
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


@auth_router.post(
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


# Shared by the template's routes until later tickets replace them
REFUSALS = describe_refusals(ForeignOrigin, InvalidRequest)

login_router = APIRouter(tags=["login"], responses=REFUSALS)
users_router = APIRouter(prefix="/users", tags=["users"], responses=REFUSALS)


@login_router.post("/login/access-token")
async def login_access_token(
    session: SessionDep,
    form_data: Annotated[OAuth2PasswordRequestForm, Depends()],
    now: Now,
) -> Token:
    """
    OAuth2 compatible token login, get an access token for future requests
    """
    user = await service.authenticate(
        session=session, email=form_data.username, password=form_data.password
    )
    if not user:
        raise HTTPException(status_code=400, detail="Incorrect email or password")
    # Signing in may have replaced an outdated password hash
    await session.commit()
    return Token(access_token=security.create_access_token(user.id, now=now))


@login_router.post("/login/test-token", response_model=UserPublic)
async def test_token(current_user: CurrentUser) -> Any:
    """
    Test access token
    """
    return current_user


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
router.include_router(auth_router)
router.include_router(login_router)
router.include_router(users_router)
