from datetime import timedelta
from http.cookies import SimpleCookie

from httpx import AsyncClient

from tests.conftest import Clock
from tests.utils.user import read_me, send_sign_up, sign_up
from tests.utils.utils import random_email


async def test_tokens_travel_only_in_protected_cookies(client: AsyncClient) -> None:
    r = await send_sign_up(client, email=random_email())

    cookies = SimpleCookie[str]()
    for header in r.headers.get_list("set-cookie"):
        cookies.load(header)
    assert set(cookies) == {"access_token", "refresh_token"}
    assert cookies["access_token"]["max-age"] == str(10 * 60)
    assert cookies["refresh_token"]["max-age"] == str(24 * 60 * 60)
    for cookie in cookies.values():
        assert cookie["httponly"]
        assert cookie["secure"]
        assert cookie["samesite"] == "lax"
        assert cookie.value not in r.text


async def test_current_person_is_refused_without_a_session(client: AsyncClient) -> None:
    r = await read_me(client)

    assert r.status_code == 401
    assert r.json()["code"] == "not_signed_in"


async def test_current_person_is_refused_with_a_forged_token(
    client: AsyncClient,
) -> None:
    client.cookies.set("access_token", "forged")

    r = await read_me(client)

    assert r.status_code == 401
    assert r.json()["code"] == "not_signed_in"


async def test_access_token_lives_10_minutes(client: AsyncClient, clock: Clock) -> None:
    await sign_up(client)

    clock.advance(timedelta(minutes=9, seconds=58))
    assert (await read_me(client)).status_code == 200

    clock.advance(timedelta(seconds=2))
    r = await read_me(client)
    assert r.status_code == 401
    assert r.json()["code"] == "not_signed_in"
