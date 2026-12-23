import uuid
from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.db import Base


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
    """A token that renews a session once, kept afterwards to notice a replay."""

    __tablename__ = "refresh_token"

    # The token itself is only in the person's cookie
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    # Ending a session deletes it together with its tokens
    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("user_session.id", ondelete="CASCADE"), index=True
    )
    replaced_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
