import uuid
from datetime import datetime
from typing import Annotated

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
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


# The length and the common passwords are checked by check_new_password(),
# because each has its own error code
NewPasswordText = Annotated[
    str,
    AfterValidator(_check_encodable),
    Field(description="8 to 128 characters, and not one of the most common passwords"),
]


class ConfirmEmailForm(BaseModel):
    token: Annotated[
        str,
        AfterValidator(_check_encodable),
        Field(description="The `token` from the address of the emailed link"),
    ]


class UpdatePassword(BaseModel):
    current_password: str = Field(min_length=8, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


# Properties to return via API, id is always required
class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    email: EmailStr = Field(max_length=255)
    full_name: str | None = Field(default=None, max_length=255)
    id: uuid.UUID
    created_at: datetime | None = None


# Generic message
class Message(BaseModel):
    message: str


# JSON payload containing access token
class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"


class NewPassword(BaseModel):
    token: str
    new_password: str = Field(min_length=8, max_length=128)
