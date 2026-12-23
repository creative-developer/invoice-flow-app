import asyncio

import pytest
from httpx import AsyncClient

from tests.conftest import open_browser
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
