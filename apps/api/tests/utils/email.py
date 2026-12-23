import re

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


def assert_link_expired(r: Response) -> None:
    assert r.status_code == 410
    assert r.json()["code"] == "link_expired"
