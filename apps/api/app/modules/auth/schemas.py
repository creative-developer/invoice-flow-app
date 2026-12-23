from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    EmailStr,
    Field,
    StringConstraints,
)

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


def _check_encodable(value: str) -> str:
    # JSON can carry half of a surrogate pair, which cannot be hashed.
    # UnicodeEncodeError is a ValueError, so Pydantic reports the field.
    value.encode()
    return value


PasswordText = Annotated[str, AfterValidator(_check_encodable)]

# The length and the common passwords are checked by check_new_password(),
# because each has its own error code
NewPasswordText = Annotated[
    PasswordText,
    Field(description="8 to 128 characters, and not one of the most common passwords"),
]


class SignInForm(BaseModel):
    email: EmailStr
    password: PasswordText
    remember_me: bool = Field(
        default=False, description="Stay signed in for 30 days instead of 1"
    )


LinkToken = Annotated[
    str,
    AfterValidator(_check_encodable),
    Field(description="The `token` from the address of the emailed link"),
]


class ConfirmEmailForm(BaseModel):
    token: LinkToken


class RequestPasswordResetForm(BaseModel):
    email: EmailStr


class ResetPasswordForm(BaseModel):
    token: LinkToken
    new_password: NewPasswordText


class UpdatePassword(BaseModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


# Generic message
class Message(BaseModel):
    message: str
