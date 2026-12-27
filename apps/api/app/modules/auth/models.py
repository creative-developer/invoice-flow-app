import uuid
from datetime import datetime
from enum import StrEnum

from sqlalchemy import ARRAY, DateTime, Enum, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


def _enum_column_type(enum: type[StrEnum]) -> Enum:
    # Text in the database, so that a new value needs no change of a database type
    return Enum(
        enum,
        native_enum=False,
        length=40,
        values_callable=lambda members: [member.value for member in members],
    )


class User(Base):
    __tablename__ = "user"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    # Kept as typed; the index below makes it unique regardless of letter case
    email: Mapped[str] = mapped_column(String(255))
    hashed_password: Mapped[str]
    full_name: Mapped[str] = mapped_column(String(255))
    email_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


Index("ix_user_email_lower", func.lower(User.email), unique=True)


class UserSession(Base):
    """One sign-in on one device."""

    __tablename__ = "user_session"

    id: Mapped[uuid.UUID] = mapped_column(primary_key=True, default=uuid.uuid4)
    person_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("user.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RefreshToken(Base):
    """A token that renews a session, kept after it is replaced to notice a replay."""

    __tablename__ = "refresh_token"

    # The token itself is only in the person's cookie
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    # Ending a session deletes it together with its tokens
    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("user_session.id", ondelete="CASCADE"), index=True
    )
    # The first time it was used to refresh
    replaced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    # The token it was issued in exchange for. A sign-in's first token has none.
    # One token may have several replacements, if answers with them were lost.
    issued_for: Mapped[str | None] = mapped_column(
        ForeignKey("refresh_token.token_hash"), index=True
    )


class LinkKind(StrEnum):
    CONFIRM_EMAIL = "confirm_email"
    RESET_PASSWORD = "reset_password"


class EmailedLink(Base):
    """A link that still works, unless it has expired."""

    __tablename__ = "emailed_link"

    # A person has at most one working link of each kind
    person_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("user.id"), primary_key=True
    )
    kind: Mapped[LinkKind] = mapped_column(
        _enum_column_type(LinkKind), primary_key=True
    )
    # The token itself is only in the message
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class CountedAction(StrEnum):
    CONFIRMATION_MESSAGE = "confirmation_message"
    RESET_MESSAGE = "reset_message"
    RESET_REQUEST_FROM_IP = "reset_request_from_ip"
    SIGN_UP = "sign_up"
    WRONG_PASSWORD_FOR_EMAIL = "wrong_password_for_email"
    WRONG_PASSWORD_FROM_IP = "wrong_password_from_ip"


class AttemptCounter(Base):
    """The recent attempts at one action, by or for one subject."""

    __tablename__ = "attempt_counter"

    action: Mapped[CountedAction] = mapped_column(
        _enum_column_type(CountedAction), primary_key=True
    )
    # Whose attempts these are, such as an email in lower case or an IP
    subject: Mapped[str] = mapped_column(String(255), primary_key=True)
    # Oldest first. Attempts older than the action's longest limit are dropped,
    # except wrong passwords for an email: those stay until a sign-in or a reset.
    attempted_at: Mapped[list[datetime]] = mapped_column(ARRAY(DateTime(timezone=True)))
