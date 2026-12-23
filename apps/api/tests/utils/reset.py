import json

from httpx import AsyncClient, Response

from app.core.config import settings
from tests.conftest import SentEmail
from tests.utils.email import token_from_link

NEW_PASSWORD = "a-new-long-password"


async def ask_for_reset(client: AsyncClient, email: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/request-password-reset", json={"email": email}
    )


async def reset(
    client: AsyncClient, token: str, password: str = NEW_PASSWORD
) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/reset-password",
        # Escaped, because httpx cannot send half of a surrogate pair itself
        content=json.dumps({"token": token, "new_password": password}),
        headers={"Content-Type": "application/json"},
    )


async def get_reset_token(
    client: AsyncClient, outbox: list[SentEmail], email: str
) -> str:
    outbox.clear()
    assert (await ask_for_reset(client, email)).status_code == 204
    [message] = outbox
    return token_from_link(message, page="reset-password")
