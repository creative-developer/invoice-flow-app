import asyncio
from datetime import timedelta
from typing import Any

import pytest
from emails.message import Message as OutgoingEmail
from httpx import ASGITransport, AsyncClient
from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncEngine
from starlette.types import Message, Receive, Scope, Send

from app.main import app
from tests.conftest import Clock, SentEmail, open_browser
from tests.utils.email import (
    assert_link_expired,
    mail_server_down,
    token_from_link,
)
from tests.utils.reset import NEW_PASSWORD, ask_for_reset, get_reset_token, reset
from tests.utils.user import (
    assert_not_signed_in,
    read_me,
    refresh,
    send_sign_up,
    sign_in,
    sign_up,
)
from tests.utils.utils import random_email, random_lower_string


async def test_link_from_the_message_sets_a_new_password_on_any_device(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    outbox.clear()

    async with open_browser() as phone:
        r = await ask_for_reset(phone, person.email.upper())
        assert r.status_code == 204, r.text
        [email] = outbox
        assert email.to == person.email

        r = await reset(phone, token_from_link(email, page="reset-password"))

        assert r.status_code == 204, r.text
        assert "set-cookie" not in r.headers
        assert_not_signed_in(await read_me(phone))
        old = await sign_in(phone, email=person.email, password=person.password)
        assert old.status_code == 401
        new = await sign_in(phone, email=person.email, password=NEW_PASSWORD)
        assert new.status_code == 204
        assert (await read_me(phone)).json()["email_confirmed"] is True


async def test_reset_shuts_out_a_stranger_who_signed_up_with_the_email(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    async with open_browser() as strangers_phone, open_browser() as strangers_laptop:
        stranger = await sign_up(strangers_phone)
        r = await sign_in(
            strangers_laptop,
            email=stranger.email,
            password=stranger.password,
            remember_me=True,
        )
        assert r.status_code == 204

        token = await get_reset_token(client, outbox, stranger.email)
        assert (await reset(client, token)).status_code == 204

        for device in (strangers_phone, strangers_laptop):
            assert_not_signed_in(await refresh(device))
            r = await sign_in(device, email=stranger.email, password=stranger.password)
            assert r.status_code == 401
            assert r.json()["code"] == "wrong_email_or_password"
    r = await sign_in(client, email=stranger.email, password=NEW_PASSWORD)
    assert r.status_code == 204


async def test_reset_keeps_other_peoples_sessions(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    await sign_up(client)
    async with open_browser() as other:
        person = await sign_up(other)
        token = await get_reset_token(other, outbox, person.email)
        assert (await reset(other, token)).status_code == 204

    assert (await refresh(client)).status_code == 204


async def test_simultaneous_sign_in_with_the_old_password_does_not_survive(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)

    async def sign_in_repeatedly(device: AsyncClient) -> None:
        for _ in range(5):
            await sign_in(device, email=person.email, password=person.password)

    async with open_browser() as one, open_browser() as two, open_browser() as three:
        devices = [one, two, three]
        r, *_ = await asyncio.gather(
            reset(client, token), *(sign_in_repeatedly(device) for device in devices)
        )
        assert r.status_code == 204
        for device in devices:
            assert_not_signed_in(await refresh(device))


async def test_answer_is_the_same_and_sent_first_for_known_and_unknown_emails(
    client: AsyncClient,
    engine: AsyncEngine,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    person = await sign_up(client)
    # What the app does during one request, in order
    steps: list[str] = []

    def note_statement(*_: Any) -> None:
        steps.append("database")

    def note_message(*_: Any, **__: Any) -> None:
        steps.append("message")

    async def app_noting_the_answer(scope: Scope, receive: Receive, send: Send) -> None:
        async def note_answer(message: Message) -> None:
            await send(message)
            if message["type"] == "http.response.body" and not message.get("more_body"):
                steps.append("answer")

        await app(scope, receive, note_answer)

    monkeypatch.setattr(OutgoingEmail, "send", note_message)
    event.listen(engine.sync_engine, "before_cursor_execute", note_statement)
    try:
        async with open_browser() as browser:
            async with AsyncClient(
                transport=ASGITransport(app=app_noting_the_answer),
                base_url=browser.base_url,
                headers=browser.headers,
            ) as observed:
                known = await ask_for_reset(observed, person.email)
                known_steps = steps.copy()
                steps.clear()
                unknown = await ask_for_reset(observed, random_email())
    finally:
        event.remove(engine.sync_engine, "before_cursor_execute", note_statement)

    assert known.status_code == unknown.status_code == 204
    assert known.content == unknown.content
    assert known.headers == unknown.headers
    # Nothing that could take longer for a known email comes before the answer
    assert known_steps[0] == steps[0] == "answer"
    assert known_steps[-1] == "message"
    assert "message" not in steps


async def test_one_message_a_minute_counted_apart_from_confirmation_messages(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    person = await sign_up(client)
    # The confirmation message of the same moment does not count
    token = await get_reset_token(client, outbox, person.email)

    clock.advance(timedelta(seconds=59))
    # Letter case does not make it another address
    r = await ask_for_reset(client, person.email.upper())
    assert r.status_code == 204
    assert r.content == b""
    assert len(outbox) == 1

    # The request over the limit did not count and did not cancel the link
    clock.advance(timedelta(seconds=1))
    assert (await reset(client, token)).status_code == 204
    assert (await ask_for_reset(client, person.email)).status_code == 204
    assert len(outbox) == 2


@pytest.mark.usefixtures("clock")
async def test_every_spelling_of_an_email_shares_the_message_limit(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    name = random_lower_string()
    # PostgreSQL finds the same person by both, though Python's lower() differs
    plain, dotted = f"i{name}@example.com", f"\u0130{name}@example.com"
    assert (await send_sign_up(client, email=dotted)).status_code == 201
    outbox.clear()

    for email in (plain, dotted, plain.upper()):
        assert (await ask_for_reset(client, email)).status_code == 204

    assert len(outbox) == 1


async def test_five_messages_an_hour(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    person = await sign_up(client)
    outbox.clear()
    for _ in range(5):
        assert (await ask_for_reset(client, person.email)).status_code == 204
        clock.advance(timedelta(minutes=1))
    assert len(outbox) == 5

    clock.advance(timedelta(minutes=55) - timedelta(seconds=1))
    assert (await ask_for_reset(client, person.email)).status_code == 204
    assert len(outbox) == 5

    clock.advance(timedelta(seconds=1))
    assert (await ask_for_reset(client, person.email)).status_code == 204
    assert len(outbox) == 6


async def test_parallel_requests_send_one_message(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    outbox.clear()

    answers = await asyncio.gather(
        *(ask_for_reset(client, person.email) for _ in range(5))
    )

    assert [r.status_code for r in answers] == [204] * 5
    assert len(outbox) == 1


async def test_link_works_once(client: AsyncClient, outbox: list[SentEmail]) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)

    assert (await reset(client, token)).status_code == 204
    assert_link_expired(await reset(client, token, "another-long-password"))

    r = await sign_in(client, email=person.email, password=NEW_PASSWORD)
    assert r.status_code == 204


async def test_simultaneous_uses_of_one_link_set_one_password(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)
    passwords = [f"new-long-password-{n}" for n in range(5)]

    answers = await asyncio.gather(
        *(reset(client, token, password) for password in passwords)
    )

    assert sorted(r.status_code for r in answers) == [204, 410, 410, 410, 410]
    for r, password in zip(answers, passwords, strict=True):
        signed_in = await sign_in(client, email=person.email, password=password)
        assert signed_in.status_code == (204 if r.status_code == 204 else 401)


async def test_failed_send_gets_the_usual_answer_and_can_be_repeated(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    person = await sign_up(client)
    with mail_server_down():
        r = await ask_for_reset(client, person.email)
    assert r.status_code == 204, r.text
    assert r.content == b""

    clock.advance(timedelta(minutes=1))
    token = await get_reset_token(client, outbox, person.email)
    assert (await reset(client, token)).status_code == 204


async def test_link_lives_1_hour(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    asked_at = clock.now
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)
    other = await sign_up(client)
    other_token = await get_reset_token(client, outbox, other.email)

    clock.now = asked_at + timedelta(hours=1) - timedelta(seconds=1)
    assert (await reset(client, token)).status_code == 204

    clock.now = asked_at + timedelta(hours=1)
    assert_link_expired(await reset(client, other_token))


async def test_new_message_cancels_the_previous_link(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    person = await sign_up(client)
    first = await get_reset_token(client, outbox, person.email)
    clock.advance(timedelta(minutes=1))
    second = await get_reset_token(client, outbox, person.email)

    assert_link_expired(await reset(client, first))
    assert (await reset(client, second)).status_code == 204


async def test_twenty_requests_an_hour_from_one_ip(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock
) -> None:
    person = await sign_up(client)
    outbox.clear()
    ip = "198.51.100.77"
    async with open_browser(ip=ip) as one, open_browser(ip=ip) as two:
        # Those for unknown emails count too
        for _ in range(20):
            assert (await ask_for_reset(one, random_email())).status_code == 204

        # The usual answer, but no message
        assert (await ask_for_reset(two, person.email)).status_code == 204
        assert outbox == []
        assert (await ask_for_reset(client, person.email)).status_code == 204
        assert len(outbox) == 1

        clock.advance(timedelta(hours=1))
        assert (await ask_for_reset(two, person.email)).status_code == 204
        assert len(outbox) == 2


async def test_unknown_link_is_refused(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    await sign_up(client)
    [confirmation] = outbox

    assert_link_expired(await reset(client, "unknown"))
    # A link of the other kind does not work here either
    token = token_from_link(confirmation, page="confirm-email")
    assert_link_expired(await reset(client, token))


@pytest.mark.parametrize(
    ("password", "code"),
    [
        ("short77", "password_too_short"),
        ("x" * 129, "password_too_long"),
        ("Password123", "password_too_common"),
        ("\ud800-long-enough", "invalid_request"),
    ],
)
async def test_refused_password_does_not_use_the_link_up(
    client: AsyncClient, outbox: list[SentEmail], password: str, code: str
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)

    r = await reset(client, token, password)

    assert r.status_code == 422
    assert r.json()["code"] == code
    assert (await reset(client, token)).status_code == 204


@pytest.mark.parametrize("origin", [None, "https://evil.example"])
async def test_requests_from_another_site_change_nothing(
    client: AsyncClient, outbox: list[SentEmail], clock: Clock, origin: str | None
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)
    clock.advance(timedelta(minutes=1))

    async with open_browser() as other_site:
        del other_site.headers["origin"]
        if origin:
            other_site.headers["origin"] = origin
        for r in (
            await ask_for_reset(other_site, person.email),
            await reset(other_site, token),
        ):
            assert r.status_code == 403
            assert r.json()["code"] == "foreign_origin"

    assert len(outbox) == 1
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 204
    assert (await reset(client, token)).status_code == 204
