import asyncio
from datetime import timedelta

import pytest
from httpx import AsyncClient, Response

from app.core.config import settings
from tests.conftest import Clock, SentEmail, open_browser
from tests.utils.email import (
    assert_link_expired,
    mail_server_down,
    token_from_link,
)
from tests.utils.user import assert_not_signed_in, read_me, refresh, sign_up
from tests.utils.utils import assert_too_many_attempts


async def confirm(client: AsyncClient, token: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/confirm-email", json={"token": token}
    )


async def is_confirmed(client: AsyncClient) -> bool:
    r = await read_me(client)
    assert r.status_code == 200, r.text
    confirmed: bool = r.json()["email_confirmed"]
    return confirmed


async def test_link_from_the_sign_up_message_confirms_the_email_on_any_device(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    [email] = outbox
    assert email.to == person.email
    assert await is_confirmed(client) is False

    async with open_browser() as phone:
        r = await confirm(phone, token_from_link(email, page="confirm-email"))

        assert r.status_code == 204, r.text
        assert "set-cookie" not in r.headers
        assert_not_signed_in(await read_me(phone))
    assert await is_confirmed(client) is True


async def test_link_works_once(client: AsyncClient, outbox: list[SentEmail]) -> None:
    await sign_up(client)
    token = token_from_link(outbox[-1], page="confirm-email")

    assert (await confirm(client, token)).status_code == 204
    assert_link_expired(await confirm(client, token))
    assert await is_confirmed(client) is True


async def test_simultaneous_uses_of_one_link_confirm_once(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    await sign_up(client)
    token = token_from_link(outbox[-1], page="confirm-email")
    # Opens the database connections, or the first request ends before the others start
    await asyncio.gather(*(read_me(client) for _ in range(5)))

    answers = await asyncio.gather(*(confirm(client, token) for _ in range(5)))

    assert sorted(r.status_code for r in answers) == [204, 410, 410, 410, 410]
    assert await is_confirmed(client) is True


async def test_link_lives_24_hours(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    signed_up_at = clock.now
    await sign_up(client)
    token = token_from_link(outbox[-1], page="confirm-email")
    async with open_browser() as other:
        await sign_up(other)
    other_token = token_from_link(outbox[-1], page="confirm-email")

    clock.now = signed_up_at + timedelta(hours=24) - timedelta(seconds=1)
    assert (await confirm(client, token)).status_code == 204

    clock.now = signed_up_at + timedelta(hours=24)
    assert_link_expired(await confirm(client, other_token))


@pytest.mark.parametrize("token", ["", "unknown", "x" * 10_000])
async def test_unknown_link_is_refused(client: AsyncClient, token: str) -> None:
    assert_link_expired(await confirm(client, token))


async def test_confirming_from_another_site_does_not_use_the_link_up(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    await sign_up(client)
    token = token_from_link(outbox[-1], page="confirm-email")

    async with open_browser() as other_site:
        other_site.headers["origin"] = "https://evil.example"
        foreign = await confirm(other_site, token)
        del other_site.headers["origin"]
        missing = await confirm(other_site, token)

    assert foreign.status_code == missing.status_code == 403
    assert foreign.json()["code"] == missing.json()["code"] == "foreign_origin"
    assert await is_confirmed(client) is False
    assert (await confirm(client, token)).status_code == 204


async def test_failed_send_does_not_undo_the_sign_up(client: AsyncClient) -> None:
    with mail_server_down():
        person = await sign_up(client)

    assert (await read_me(client)).json()["email"] == person.email
    assert await is_confirmed(client) is False


async def ask_again(client: AsyncClient) -> Response:
    return await client.post(f"{settings.API_V1_STR}/auth/confirmation-message")


async def test_new_message_cancels_the_previous_link(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    person = await sign_up(client)
    clock.advance(timedelta(minutes=1))

    r = await ask_again(client)

    assert r.status_code == 204, r.text
    first, second = outbox
    assert second.to == person.email
    assert_link_expired(
        await confirm(client, token_from_link(first, page="confirm-email"))
    )
    r = await confirm(client, token_from_link(second, page="confirm-email"))
    assert r.status_code == 204
    assert await is_confirmed(client) is True


async def test_failed_send_of_a_new_message_can_be_repeated(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    await sign_up(client)
    outbox.clear()
    clock.advance(timedelta(minutes=1))
    with mail_server_down():
        r = await ask_again(client)
    assert r.status_code == 204, r.text

    # The failed message counts too
    assert_too_many_attempts(await ask_again(client), retry_after=timedelta(minutes=1))
    clock.advance(timedelta(minutes=1))
    assert (await ask_again(client)).status_code == 204
    [email] = outbox
    r = await confirm(client, token_from_link(email, page="confirm-email"))
    assert r.status_code == 204


async def test_asking_again_requires_being_signed_in(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    r = await ask_again(client)

    assert_not_signed_in(r)
    assert outbox == []


@pytest.mark.parametrize("origin", [None, "https://evil.example"])
async def test_asking_again_from_another_site_sends_nothing(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock, origin: str | None
) -> None:
    await sign_up(client)
    clock.advance(timedelta(minutes=1))
    del client.headers["origin"]
    if origin:
        client.headers["origin"] = origin

    r = await ask_again(client)

    assert r.status_code == 403
    assert r.json()["code"] == "foreign_origin"
    assert len(outbox) == 1


async def test_one_message_a_minute_counting_the_sign_up_message(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    await sign_up(client)

    clock.advance(timedelta(seconds=59))
    assert_too_many_attempts(await ask_again(client), retry_after=timedelta(seconds=1))

    # The refused request sent nothing and left the first link working
    [email] = outbox
    clock.advance(timedelta(seconds=1))
    r = await confirm(client, token_from_link(email, page="confirm-email"))
    assert r.status_code == 204
    # Nor did it count: the next message is allowed on time
    assert (await ask_again(client)).status_code == 204


async def test_five_messages_an_hour_counting_the_sign_up_message(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    await sign_up(client)
    for _ in range(4):
        clock.advance(timedelta(minutes=1))
        assert (await ask_again(client)).status_code == 204

    clock.advance(timedelta(minutes=5))
    r = await ask_again(client)
    assert_too_many_attempts(r, retry_after=timedelta(minutes=51))
    assert len(outbox) == 5

    # Someone else's messages are counted separately
    async with open_browser() as other:
        await sign_up(other)
        assert len(outbox) == 6

    clock.advance(timedelta(minutes=51))
    # The 10-minute access token has expired by now
    assert (await refresh(client)).status_code == 204
    assert (await ask_again(client)).status_code == 204
    # The second message was sent a minute after the first one
    clock.advance(timedelta(seconds=59))
    assert_too_many_attempts(await ask_again(client), retry_after=timedelta(seconds=1))
    clock.advance(timedelta(seconds=1))
    assert (await ask_again(client)).status_code == 204


async def test_parallel_requests_cannot_slip_past_the_limit(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    await sign_up(client)
    outbox.clear()
    clock.advance(timedelta(minutes=1))

    answers = await asyncio.gather(*(ask_again(client) for _ in range(5)))

    assert sorted(r.status_code for r in answers) == [204, 429, 429, 429, 429]
    assert len(outbox) == 1
