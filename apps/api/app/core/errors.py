"""The one shape of every expected refusal, and the codes the web app relies on."""

from enum import StrEnum
from typing import Any, ClassVar

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel


class ErrorCode(StrEnum):
    """Stable: the web app turns these into text. Never rename one."""

    DISPOSABLE_EMAIL = "disposable_email"
    EMAIL_TAKEN = "email_taken"
    FOREIGN_ORIGIN = "foreign_origin"
    INVALID_REQUEST = "invalid_request"
    LINK_EXPIRED = "link_expired"
    LINK_FOR_ANOTHER_ACCOUNT = "link_for_another_account"
    NOT_SIGNED_IN = "not_signed_in"
    PASSWORD_TOO_COMMON = "password_too_common"
    PASSWORD_TOO_LONG = "password_too_long"
    PASSWORD_TOO_SHORT = "password_too_short"
    TOO_MANY_ATTEMPTS = "too_many_attempts"
    WRONG_CURRENT_PASSWORD = "wrong_current_password"
    WRONG_EMAIL_OR_PASSWORD = "wrong_email_or_password"


class ErrorResponse(BaseModel):
    code: ErrorCode
    # For developers; the web app shows its own text for each code
    message: str
    # With `invalid_request`: the names of the fields that are missing or wrong
    fields: list[str]
    # With `too_many_attempts`: the number of seconds to wait
    retry_after: int | None


class Refusal(Exception):
    """An expected refusal. Raise a subclass; the handler below answers with it."""

    status_code: ClassVar[int]
    code: ClassVar[ErrorCode]
    message: ClassVar[str]
    # Seconds until the same request can succeed, if waiting helps
    retry_after: int | None = None


class SavedRefusal(Refusal):
    """A refusal that keeps what the request has changed, such as a counted attempt.

    The database session commits it (`app/core/db.py`), so the route has nothing to
    do. Raise it only while the session holds nothing but what must be kept.
    """


class NotSignedIn(Refusal):
    status_code = status.HTTP_401_UNAUTHORIZED
    code = ErrorCode.NOT_SIGNED_IN
    message = "Sign in first"


class InvalidRequest(Refusal):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = ErrorCode.INVALID_REQUEST
    message = "Some fields are missing or wrong"


def describe_refusals(*refusals: type[Refusal]) -> dict[int | str, dict[str, Any]]:
    """A route's `responses`, so that the contract lists its refusals."""
    responses: dict[int | str, dict[str, Any]] = {}
    for refusal in refusals:
        line = f"`{refusal.code}`: {refusal.message}"
        response = responses.setdefault(refusal.status_code, {"model": ErrorResponse})
        response["description"] = "\n\n".join(
            filter(None, [response.get("description"), line])
        )
    return responses


def _answer(
    refusal: Refusal | type[Refusal], fields: list[str] | None = None
) -> JSONResponse:
    body = ErrorResponse(
        code=refusal.code,
        message=refusal.message,
        fields=fields or [],
        retry_after=refusal.retry_after,
    )
    headers = {}
    if refusal.retry_after is not None:
        headers["Retry-After"] = str(refusal.retry_after)
    return JSONResponse(
        body.model_dump(mode="json"), status_code=refusal.status_code, headers=headers
    )


async def _answer_refusal(_: Request, exc: Exception) -> JSONResponse:
    assert isinstance(exc, Refusal)
    return _answer(exc)


async def _answer_invalid_request(_: Request, exc: Exception) -> JSONResponse:
    # FastAPI's own answer repeats the input, which may hold a password
    assert isinstance(exc, RequestValidationError)
    # A location is where the value came from and its name, as in ("body", "email")
    names = [error["loc"][1] for error in exc.errors() if len(error["loc"]) > 1]
    fields = [name for name in dict.fromkeys(names) if isinstance(name, str)]
    return _answer(InvalidRequest, fields)


def add_error_handlers(app: FastAPI) -> None:
    app.add_exception_handler(Refusal, _answer_refusal)
    app.add_exception_handler(RequestValidationError, _answer_invalid_request)
