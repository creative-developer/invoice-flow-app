import pytest
from httpx import AsyncClient

from app.core.config import settings
from tests.utils.user import auth_headers, read_me, send_sign_up, sign_in, sign_up
from tests.utils.utils import random_email, random_lower_string


@pytest.mark.parametrize(
    "origin",
    [
        None,
        "null",
        "https://evil.example",
        f"{settings.FRONTEND_HOST}.evil.example",
    ],
)
async def test_sign_up_from_another_site_changes_nothing(
    client: AsyncClient, origin: str | None
) -> None:
    email = random_email()
    our_origin = client.headers.pop("origin")
    if origin:
        client.headers["origin"] = origin

    r = await send_sign_up(client, email=email)

    assert r.status_code == 403
    assert r.json()["code"] == "foreign_origin"
    assert "set-cookie" not in r.headers
    # The email is still free
    client.headers["origin"] = our_origin
    assert (await send_sign_up(client, email=email)).status_code == 201


async def test_signed_in_action_from_another_site_changes_nothing(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)
    headers = await auth_headers(client, person)

    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        headers={**headers, "Origin": "https://evil.example"},
        json={
            "current_password": person.password,
            "new_password": random_lower_string(),
        },
    )

    assert r.status_code == 403
    assert r.json()["code"] == "foreign_origin"
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 200


async def test_reading_needs_no_origin(client: AsyncClient) -> None:
    await sign_up(client)
    # Browsers leave the header out of ordinary reads
    del client.headers["origin"]

    assert (await read_me(client)).status_code == 200
