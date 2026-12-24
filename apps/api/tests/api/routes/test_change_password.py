import asyncio

import pytest
from httpx import AsyncClient, Response

from tests.conftest import SentEmail, open_browser
from tests.utils.email import assert_link_expired
from tests.utils.reset import get_reset_token, reset
from tests.utils.user import (
    assert_not_signed_in,
    change_password,
    read_me,
    refresh,
    sign_in,
    sign_up,
)

NEW_PASSWORD = "a-brand-new-password"


async def test_changing_the_password_ends_every_other_session(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)

    async with (
        open_browser() as phone,
        open_browser() as tablet,
        open_browser() as someone_else,
    ):
        for device in (phone, tablet):
            await sign_in(device, email=person.email, password=person.password)
        await sign_up(someone_else)
        # The kept session is the one that asks, not the oldest or the newest
        assert (await refresh(phone)).status_code == 204

        r = await change_password(phone, current=person.password, new=NEW_PASSWORD)

        assert r.status_code == 204, r.text
        assert (await read_me(phone)).status_code == 200
        assert (await refresh(phone)).status_code == 204
        assert_not_signed_in(await refresh(client))
        assert_not_signed_in(await refresh(tablet))
        assert (await refresh(someone_else)).status_code == 204


async def test_only_the_new_password_signs_in_after_the_change(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)

    await change_password(client, current=person.password, new=NEW_PASSWORD)

    async with open_browser() as other_device:
        old = await sign_in(other_device, email=person.email, password=person.password)
        assert old.status_code == 401
        new = await sign_in(other_device, email=person.email, password=NEW_PASSWORD)
        assert new.status_code == 204


async def test_changing_the_password_cancels_the_reset_link(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)

    r = await change_password(client, current=person.password, new=NEW_PASSWORD)
    assert r.status_code == 204, r.text

    assert_link_expired(await reset(client, token, "a-password-from-the-link"))
    r = await sign_in(client, email=person.email, password=NEW_PASSWORD)
    assert r.status_code == 204


async def test_wrong_current_password_keeps_the_reset_link(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)

    r = await change_password(client, current="not-the-password", new=NEW_PASSWORD)
    assert r.status_code == 400

    assert (await reset(client, token)).status_code == 204


# Spread over the change, so that the reset meets each of its steps
@pytest.mark.parametrize("delay", [n * 0.015 for n in range(10)])
async def test_only_one_of_a_simultaneous_change_and_reset_succeeds(
    client: AsyncClient, outbox: list[SentEmail], delay: float
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)
    password_from_link = "a-password-from-the-link"

    async def reset_a_little_later() -> Response:
        await asyncio.sleep(delay)
        return await reset(client, token, password_from_link)

    # A deadlock between them would be an error of the server
    changed, was_reset = await asyncio.gather(
        change_password(client, current=person.password, new=NEW_PASSWORD),
        reset_a_little_later(),
    )

    if changed.status_code == 204:
        assert_link_expired(was_reset)
        password = NEW_PASSWORD
    else:
        assert changed.status_code == 400
        assert was_reset.status_code == 204
        password = password_from_link
    r = await sign_in(client, email=person.email, password=password)
    assert r.status_code == 204


async def test_wrong_current_password_changes_nothing(client: AsyncClient) -> None:
    person = await sign_up(client)

    async with open_browser() as other_device:
        await sign_in(other_device, email=person.email, password=person.password)

        r = await change_password(client, current="not-the-password", new=NEW_PASSWORD)

        assert r.status_code == 400
        assert r.json()["code"] == "wrong_current_password"
        assert (await refresh(client)).status_code == 204
        assert (await refresh(other_device)).status_code == 204
        r = await sign_in(client, email=person.email, password=person.password)
        assert r.status_code == 204


@pytest.mark.parametrize(
    ("password", "code"),
    [
        ("7-chars", "password_too_short"),
        ("x" * 129, "password_too_long"),
        ("PassWord123", "password_too_common"),
    ],
)
async def test_new_password_follows_the_sign_up_rules(
    client: AsyncClient, password: str, code: str
) -> None:
    person = await sign_up(client)

    async with open_browser() as other_device:
        await sign_in(other_device, email=person.email, password=person.password)

        r = await change_password(client, current=person.password, new=password)

        assert r.status_code == 422
        assert r.json()["code"] == code
        assert password not in r.text
        assert (await refresh(other_device)).status_code == 204
        r = await sign_in(client, email=person.email, password=person.password)
        assert r.status_code == 204


async def test_changing_the_password_needs_a_signed_in_person(
    client: AsyncClient,
) -> None:
    r = await change_password(client, current="a-long-password", new=NEW_PASSWORD)

    assert_not_signed_in(r)


async def test_sign_in_with_the_old_password_cannot_outlive_the_change(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)
    devices = [open_browser() for _ in range(8)]

    async def sign_in_a_little_later(device: AsyncClient, delay: float) -> None:
        await asyncio.sleep(delay)
        await sign_in(device, email=person.email, password=person.password)

    # Spread over the change, so that some check the old password just before it
    await asyncio.gather(
        change_password(client, current=person.password, new=NEW_PASSWORD),
        *(sign_in_a_little_later(d, i * 0.015) for i, d in enumerate(devices)),
    )

    for device in devices:
        assert_not_signed_in(await refresh(device))
        await device.aclose()
    assert (await refresh(client)).status_code == 204
