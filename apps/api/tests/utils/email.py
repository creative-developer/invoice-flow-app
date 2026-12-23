import re
from collections.abc import Generator
from contextlib import contextmanager
from typing import Any

import pytest
from emails.backend.smtp.exceptions import SMTPConnectNetworkError
from emails.message import Message as OutgoingEmail
from httpx import Response

from app.core.config import settings
from tests.conftest import SentEmail


def token_from_link(email: SentEmail, *, page: str) -> str:
    """The token in the message's link to a page of the web app."""
    link = re.search(
        rf'href="{re.escape(settings.FRONTEND_HOST)}/{page}\?token=([\w-]+)"',
        email.html,
    )
    assert link, email.html
    return link[1]


@contextmanager
def mail_server_down() -> Generator[None]:
    """No message can be sent inside this block."""

    def fail(*_: Any, **__: Any) -> None:
        raise SMTPConnectNetworkError("Connection refused")

    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(OutgoingEmail, "send", fail)
        yield


def assert_link_expired(r: Response) -> None:
    assert r.status_code == 410
    assert r.json()["code"] == "link_expired"
