import asyncio
from datetime import timedelta

import pytest
from httpx import AsyncClient

from tests.conftest import Clock, open_browser
from tests.utils.user import (
    assert_not_signed_in,
    read_cookies,
    read_me,
    refresh,
    sign_in,
    sign_up,
)


async def test_refreshing_replaces_both_tokens(
    client: AsyncClient, clock: Clock
) -> None:
    await sign_up(client)
    before = dict(client.cookies)
    clock.advance(timedelta(minutes=11))
    assert_not_signed_in(await read_me(client))

    r = await refresh(client)

    assert r.status_code == 204, r.text
    cookies = read_cookies(r)
    assert set(cookies) == {"access_token", "refresh_token"}
    for name, cookie in cookies.items():
        assert cookie.value != before[name]
        assert cookie["httponly"]
        assert cookie["secure"]
        assert cookie["samesite"] == "lax"
    assert (await read_me(client)).status_code == 200


@pytest.mark.parametrize("token", [None, "forged"])
async def test_refreshing_without_a_known_token_is_refused(
    client: AsyncClient, token: str | None
) -> None:
    r = await refresh(client, token=token)

    assert_not_signed_in(r)
    assert "set-cookie" not in r.headers


@pytest.mark.parametrize(("remember_me", "days"), [(False, 1), (True, 30)])
async def test_refreshing_does_not_extend_the_session(
    client: AsyncClient, clock: Clock, remember_me: bool, days: int
) -> None:
    person = await sign_up(client)
    await sign_in(
        client, email=person.email, password=person.password, remember_me=remember_me
    )

    clock.advance(timedelta(days=days) - timedelta(minutes=1))
    r = await refresh(client)
    assert r.status_code == 204
    assert read_cookies(r)["refresh_token"]["max-age"] == "60"
    token = client.cookies["refresh_token"]

    clock.advance(timedelta(minutes=1))
    # Sent by hand, because a browser would have dropped the cookie by now
    assert_not_signed_in(await refresh(client, token=token))


async def test_two_tabs_can_refresh_at_the_same_moment(
    client: AsyncClient, clock: Clock
) -> None:
    await sign_up(client)
    token = client.cookies["refresh_token"]

    async with open_browser() as one, open_browser() as two:
        answers = await asyncio.gather(
            refresh(one, token=token), refresh(two, token=token)
        )
        assert [r.status_code for r in answers] == [204, 204]

        # Whichever cookies the browser kept, they go on working
        clock.advance(timedelta(minutes=11))
        for tab in (one, two):
            assert (await refresh(tab)).status_code == 204
            assert (await read_me(tab)).status_code == 200


async def test_replaced_token_works_for_10_more_seconds(
    client: AsyncClient, clock: Clock
) -> None:
    await sign_up(client)
    token = client.cookies["refresh_token"]
    assert (await refresh(client)).status_code == 204
    # The new token is used too, so only the 10 seconds keep the old one working
    assert (await refresh(client)).status_code == 204

    async with open_browser() as other_tab:
        clock.advance(timedelta(seconds=10))
        assert (await refresh(other_tab, token=token)).status_code == 204

        clock.advance(timedelta(minutes=11))
        for tab in (client, other_tab):
            assert (await refresh(tab)).status_code == 204
            assert (await read_me(tab)).status_code == 200


async def test_token_works_until_an_answer_to_it_arrives(
    client: AsyncClient, clock: Clock
) -> None:
    await sign_up(client)
    # So that the token is itself a replacement
    assert (await refresh(client)).status_code == 204
    token = client.cookies["refresh_token"]

    # The new cookies go to a browser that is thrown away, as if they were lost
    for _ in range(3):
        async with open_browser() as lost:
            assert (await refresh(lost, token=token)).status_code == 204
        clock.advance(timedelta(minutes=11))

    assert (await refresh(client, token=token)).status_code == 204
    assert (await read_me(client)).status_code == 200
    clock.advance(timedelta(minutes=11))
    assert (await refresh(client)).status_code == 204
    # The last answer has arrived, so now the old token is a replay
    assert_not_signed_in(await refresh(client, token=token))
    assert_not_signed_in(await refresh(client))


async def test_replaying_a_token_later_ends_only_its_session(
    client: AsyncClient, clock: Clock
) -> None:
    person = await sign_up(client)
    stolen = client.cookies["refresh_token"]

    async with open_browser() as other_device, open_browser() as thief:
        await sign_in(other_device, email=person.email, password=person.password)
        assert (await refresh(client)).status_code == 204
        # The answer has arrived, because the token from it is used
        assert (await refresh(client)).status_code == 204
        # Using the old token again does not restart its 10 seconds
        clock.advance(timedelta(seconds=6))
        assert (await refresh(thief, token=stolen)).status_code == 204
        clock.advance(timedelta(seconds=5))

        r = await refresh(thief, token=stolen)

        assert_not_signed_in(r)
        assert "set-cookie" not in r.headers
        # Every newer token of the session is refused too
        assert_not_signed_in(await refresh(client))
        assert_not_signed_in(await refresh(thief))
        assert (await refresh(other_device)).status_code == 204
