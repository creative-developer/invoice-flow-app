from collections.abc import AsyncGenerator, Generator
from unittest.mock import patch

import pytest
import sentry_sdk
from fastapi import FastAPI
from httpx import AsyncClient
from sentry_sdk.envelope import Envelope
from sentry_sdk.transport import Transport

from app.api.main import api_router
from app.core.config import settings
from app.core.errors import add_error_handlers
from app.core.sentry import init_sentry
from app.main import app
from tests.conftest import open_browser

OLD_PASSWORD = "old-password-in-plain-text"
NEW_PASSWORD = "new-password-in-plain-text"


@pytest.fixture
def sent_to_sentry() -> Generator[list[str]]:
    """Everything the app sends to Sentry, kept in memory instead."""
    sent: list[str] = []

    class MemoryTransport(Transport):
        def capture_envelope(self, envelope: Envelope) -> None:
            sent.append(envelope.serialize().decode())

    init_sentry("http://key@localhost/1", transport=MemoryTransport)
    yield sent
    # Without a DSN the SDK sends nothing, so other tests are not affected
    sentry_sdk.init()


@pytest.fixture
async def monitored_client(
    sent_to_sentry: list[str],  # noqa: ARG001
) -> AsyncGenerator[AsyncClient]:
    # Sentry hooks into routes as they are first used, so it has to start before
    # the app handles requests, as in app/main.py. The shared app is already in use.
    monitored_app = FastAPI()
    # Points it at the test database, like the shared app
    monitored_app.dependency_overrides = app.dependency_overrides
    add_error_handlers(monitored_app)
    monitored_app.include_router(api_router, prefix=settings.API_V1_STR)
    async with open_browser(server=monitored_app) as c:
        yield c


async def test_password_change_does_not_send_passwords(
    monitored_client: AsyncClient, sent_to_sentry: list[str]
) -> None:
    # Sentry reads the body before sign-in is checked, so no token is needed
    await monitored_client.post(
        f"{settings.API_V1_STR}/auth/change-password",
        json={"current_password": OLD_PASSWORD, "new_password": NEW_PASSWORD},
    )

    sent = "".join(sent_to_sentry)
    assert "/auth/change-password" in sent
    assert OLD_PASSWORD not in sent
    assert NEW_PASSWORD not in sent


async def test_password_reset_does_not_send_password(
    monitored_client: AsyncClient, sent_to_sentry: list[str]
) -> None:
    await monitored_client.post(
        f"{settings.API_V1_STR}/auth/reset-password",
        json={"new_password": NEW_PASSWORD},
    )

    sent = "".join(sent_to_sentry)
    assert "/auth/reset-password" in sent
    assert NEW_PASSWORD not in sent


async def test_unhandled_error_does_not_send_password(
    monitored_client: AsyncClient, sent_to_sentry: list[str]
) -> None:
    with (
        patch(
            "app.modules.auth.service.get_password_hash",
            side_effect=RuntimeError("boom"),
        ),
        pytest.raises(RuntimeError, match="boom"),
    ):
        await monitored_client.post(
            f"{settings.API_V1_STR}/auth/sign-up",
            json={
                "name": "Anna",
                "email": "sentry@example.com",
                "password": NEW_PASSWORD,
            },
        )

    sent = "".join(sent_to_sentry)
    assert "RuntimeError" in sent
    assert NEW_PASSWORD not in sent
