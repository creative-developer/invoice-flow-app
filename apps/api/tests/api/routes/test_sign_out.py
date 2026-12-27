import asyncio
from datetime import timedelta

import pytest
from httpx import AsyncClient, Response

from tests.conftest import Clock, open_browser
from tests.utils.user import (
    assert_not_signed_in,
    read_cookies,
    read_me,
    refresh,
    sign_in,
    sign_out,
    sign_out_on_all_devices,
    sign_out_on_other_devices,
    sign_up,
)


def assert_clears_session_cookies(r: Response) -> None:
    assert r.status_code == 204, r.text
    cookies = read_cookies(r)
    assert set(cookies) == {"access_token", "refresh_token"}
    for cookie in cookies.values():
        assert cookie.value == ""
        assert cookie["max-age"] == "0"
        assert cookie["httponly"]
        assert cookie["secure"]
        assert cookie["samesite"] == "lax"


async def test_sign_out_ends_only_the_current_session(client: AsyncClient) -> None:
    person = await sign_up(client)
    token = client.cookies["refresh_token"]

    async with open_browser() as other_device:
        await sign_in(other_device, email=person.email, password=person.password)

        r = await sign_out(client)

        assert_clears_session_cookies(r)
        assert_not_signed_in(await read_me(client))
        assert_not_signed_in(await refresh(client, token=token))
        assert (await refresh(other_device)).status_code == 204


async def test_simultaneous_refresh_does_not_survive_a_sign_out(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)
    for _ in range(10):
        await sign_in(client, email=person.email, password=person.password)
        token = client.cookies["refresh_token"]
        async with open_browser() as one_tab, open_browser() as other_tab:
            one, signed_out, other = await asyncio.gather(
                refresh(one_tab, token=token),
                sign_out(client),
                refresh(other_tab, token=token),
            )

            assert signed_out.status_code == 204
            assert {one.status_code, other.status_code} <= {204, 401}
            assert_not_signed_in(await refresh(client, token=token))
            # Nor do the tokens they may have got just before it
            for tab in (one_tab, other_tab):
                assert_not_signed_in(await refresh(tab))


async def test_sign_out_needs_only_the_refresh_cookie(
    client: AsyncClient, clock: Clock
) -> None:
    await sign_up(client)
    token = client.cookies["refresh_token"]
    clock.advance(timedelta(minutes=11))
    # A browser drops the access token by then
    client.cookies.delete("access_token")

    assert_clears_session_cookies(await sign_out(client))

    assert_not_signed_in(await refresh(client, token=token))


@pytest.mark.parametrize("token", [None, "forged"])
async def test_sign_out_without_a_known_session_clears_the_cookies(
    client: AsyncClient, token: str | None
) -> None:
    if token:
        client.cookies.set("refresh_token", token)

    assert_clears_session_cookies(await sign_out(client))


async def test_sign_out_on_all_devices_ends_every_session(client: AsyncClient) -> None:
    person = await sign_up(client)
    token = client.cookies["refresh_token"]

    async with open_browser() as other_device, open_browser() as someone_else:
        await sign_in(other_device, email=person.email, password=person.password)
        await sign_up(someone_else)

        r = await sign_out_on_all_devices(client)

        assert_clears_session_cookies(r)
        assert_not_signed_in(await read_me(client))
        assert_not_signed_in(await refresh(client, token=token))
        assert_not_signed_in(await refresh(other_device))
        assert (await refresh(someone_else)).status_code == 204


async def test_sign_out_on_all_devices_needs_a_signed_in_person(
    client: AsyncClient, clock: Clock
) -> None:
    await sign_up(client)
    clock.advance(timedelta(minutes=11))

    r = await sign_out_on_all_devices(client)

    assert_not_signed_in(r)
    assert "set-cookie" not in r.headers
    assert (await refresh(client)).status_code == 204


async def test_sign_out_on_other_devices_keeps_only_the_current_session(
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
        r = await sign_out_on_other_devices(phone)

        assert r.status_code == 204, r.text
        assert "set-cookie" not in r.headers
        assert (await read_me(phone)).status_code == 200
        assert (await refresh(phone)).status_code == 204
        assert_not_signed_in(await refresh(client))
        assert_not_signed_in(await refresh(tablet))
        assert (await refresh(someone_else)).status_code == 204


async def test_sign_out_on_other_devices_needs_a_signed_in_person(
    client: AsyncClient,
) -> None:
    assert_not_signed_in(await sign_out_on_other_devices(client))


async def test_signed_out_device_cannot_sign_out_the_others(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)

    async with open_browser() as lost_phone:
        await sign_in(lost_phone, email=person.email, password=person.password)
        assert (await sign_out_on_other_devices(client)).status_code == 204
        # Its access token has not expired yet
        assert (await read_me(lost_phone)).status_code == 200

        assert_not_signed_in(await sign_out_on_other_devices(lost_phone))

        assert (await refresh(client)).status_code == 204


async def test_devices_that_sign_each_other_out_at_once_leave_one_signed_in(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)

    async with open_browser() as phone:
        for _ in range(10):
            for device in (client, phone):
                await sign_in(device, email=person.email, password=person.password)

            answers = await asyncio.gather(
                sign_out_on_other_devices(client), sign_out_on_other_devices(phone)
            )

            assert sorted(r.status_code for r in answers) == [204, 401]
            for device, answer in zip((client, phone), answers, strict=True):
                assert (await refresh(device)).status_code == answer.status_code
