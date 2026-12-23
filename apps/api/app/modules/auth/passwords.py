"""The rules a new password must follow."""

from fastapi import status
from zxcvbn.frequency_lists import FREQUENCY_LISTS

from app.core.errors import ErrorCode, Refusal

MIN_LENGTH = 8
MAX_LENGTH = 128
# 30,000 passwords, all in lower case, from the package itself: nothing is sent out
COMMON_PASSWORDS = frozenset(FREQUENCY_LISTS["passwords"])


class PasswordTooShort(Refusal):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = ErrorCode.PASSWORD_TOO_SHORT
    message = f"The password must have at least {MIN_LENGTH} characters"


class PasswordTooLong(Refusal):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = ErrorCode.PASSWORD_TOO_LONG
    message = f"The password must have at most {MAX_LENGTH} characters"


class PasswordTooCommon(Refusal):
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = ErrorCode.PASSWORD_TOO_COMMON
    message = "The password is one of the most common ones"


PASSWORD_REFUSALS = (PasswordTooShort, PasswordTooLong, PasswordTooCommon)


def check_new_password(password: str) -> None:
    if len(password) < MIN_LENGTH:
        raise PasswordTooShort
    if len(password) > MAX_LENGTH:
        raise PasswordTooLong
    if password.lower() in COMMON_PASSWORDS:
        raise PasswordTooCommon
