from datetime import timedelta

import pytest
from httpx import AsyncClient

from app.core.config import settings
from tests.conftest import Clock, SentEmail, open_browser
from tests.utils.email import token_from_link
from tests.utils.user import (
    change_name,
    change_password,
    confirm,
    read_me,
    refresh,
    send_sign_up,
    sign_in,
    sign_out,
    sign_out_on_all_devices,
    sign_out_on_other_devices,
    sign_up,
)
from tests.utils.utils import random_email, random_lower_string

foreign_origins = pytest.mark.parametrize(
    "origin",
    [
        None,
        "null",
        "https://evil.example",
        f"{settings.FRONTEND_HOST}.evil.example",
    ],
)


@foreign_origins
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


@foreign_origins
async def test_sign_in_and_refresh_from_another_site_change_nothing(
    client: AsyncClient, clock: Clock, origin: str | None
) -> None:
    person = await sign_up(client)
    our_origin = client.headers.pop("origin")
    if origin:
        client.headers["origin"] = origin

    for r in (
        await sign_in(client, email=person.email, password=person.password),
        await refresh(client),
    ):
        assert r.status_code == 403
        assert r.json()["code"] == "foreign_origin"
        assert "set-cookie" not in r.headers

    clock.advance(timedelta(minutes=1))
    client.headers["origin"] = our_origin
    token = client.cookies["refresh_token"]
    assert (await refresh(client)).status_code == 204
    assert (await refresh(client)).status_code == 204
    # The refused request did not use the token, so its 10 seconds start only now.
    # Otherwise this would be a late replay.
    assert (await refresh(client, token=token)).status_code == 204


@foreign_origins
async def test_signed_in_actions_from_another_site_change_nothing(
    client: AsyncClient, outbox: list[SentEmail], origin: str | None
) -> None:
    person = await sign_up(client)
    token = token_from_link(outbox[-1], page="confirm-email")
    before = (await read_me(client)).json()
    other_device = open_browser()
    await sign_in(other_device, email=person.email, password=person.password)
    our_origin = client.headers.pop("origin")
    if origin:
        client.headers["origin"] = origin

    for r in (
        await sign_out(client),
        await sign_out_on_all_devices(client),
        await sign_out_on_other_devices(client),
        await change_name(client, "Mallory"),
        await confirm(client, token),
        await change_password(
            client, current=person.password, new=random_lower_string()
        ),
    ):
        assert r.status_code == 403
        assert r.json()["code"] == "foreign_origin"
        assert "set-cookie" not in r.headers

    client.headers["origin"] = our_origin
    assert (await read_me(client)).json() == before
    assert (await refresh(client)).status_code == 204
    assert (await refresh(other_device)).status_code == 204
    await other_device.aclose()
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 204


async def test_reading_needs_no_origin(client: AsyncClient) -> None:
    await sign_up(client)
    # Browsers leave the header out of ordinary reads
    del client.headers["origin"]

    assert (await read_me(client)).status_code == 200
