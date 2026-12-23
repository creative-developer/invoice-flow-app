import asyncio
from datetime import timedelta

import pytest
from httpx import AsyncClient, Response

from tests.conftest import Clock, open_browser
from tests.utils.user import read_me, send_sign_up
from tests.utils.utils import (
    assert_too_many_attempts,
    random_email,
    random_lower_string,
)


async def try_sign_up(client: AsyncClient) -> Response:
    return await send_sign_up(client, email=random_email())


async def use_up_the_limit(client: AsyncClient) -> None:
    for _ in range(10):
        r = await try_sign_up(client)
        assert r.status_code == 201, r.text


async def test_ten_sign_ups_an_hour_from_one_ip(clock: Clock) -> None:
    async with (
        open_browser(ip="198.51.100.1") as one,
        open_browser(ip="198.51.100.1") as two,
        open_browser(ip="198.51.100.2") as elsewhere,
    ):
        await try_sign_up(one)
        clock.advance(timedelta(minutes=10))
        for _ in range(9):
            assert (await try_sign_up(one)).status_code == 201

        email = random_email()
        r = await send_sign_up(two, email=email)
        assert_too_many_attempts(r, retry_after=timedelta(minutes=50))
        assert (await read_me(two)).status_code == 401
        # The refused sign-up left nothing behind, and other addresses are free
        assert (await send_sign_up(elsewhere, email=email)).status_code == 201

        clock.advance(timedelta(minutes=50))
        assert (await try_sign_up(two)).status_code == 201
        r = await try_sign_up(two)
        assert_too_many_attempts(r, retry_after=timedelta(minutes=10))


@pytest.mark.usefixtures("clock")
async def test_taken_and_temporary_emails_count(client: AsyncClient) -> None:
    taken = random_email()
    assert (await send_sign_up(client, email=taken)).status_code == 201
    for _ in range(5):
        r = await send_sign_up(client, email=taken)
        assert r.json()["code"] == "email_taken"
    for _ in range(4):
        email = f"{random_lower_string()}@mailinator.com"
        r = await send_sign_up(client, email=email)
        assert r.json()["code"] == "disposable_email"

    for email in (taken, f"{random_lower_string()}@mailinator.com", random_email()):
        r = await send_sign_up(client, email=email)
        assert_too_many_attempts(r, retry_after=timedelta(hours=1))


@pytest.mark.usefixtures("clock")
async def test_invalid_form_and_refused_password_do_not_count(
    client: AsyncClient,
) -> None:
    for password in ("7-chars", "x" * 129, "password123"):
        for _ in range(4):
            r = await send_sign_up(client, email=random_email(), password=password)
            assert r.status_code == 422
    for _ in range(11):
        r = await send_sign_up(client, email="not-an-email")
        assert r.json()["code"] == "invalid_request"

    await use_up_the_limit(client)
    assert_too_many_attempts(await try_sign_up(client), retry_after=timedelta(hours=1))


@pytest.mark.usefixtures("clock")
async def test_parallel_attempts_cannot_slip_past_the_limit(
    client: AsyncClient,
) -> None:
    taken = random_email()
    for _ in range(8):
        await send_sign_up(client, email=taken)

    answers = await asyncio.gather(
        *(send_sign_up(client, email=taken) for _ in range(3)),
        *(try_sign_up(client) for _ in range(3)),
    )

    assert [r.status_code for r in answers].count(429) == 4
