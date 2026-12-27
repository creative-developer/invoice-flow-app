import asyncio

import pytest
from httpx import AsyncClient, Response

from app.modules.auth import service
from tests.conftest import SentEmail, open_browser
from tests.utils.email import assert_link_expired
from tests.utils.reset import get_reset_token, reset
from tests.utils.user import (
    assert_not_signed_in,
    change_password,
    refresh,
    sign_in,
    sign_up,
)

NEW_PASSWORD = "a-brand-new-password"


async def test_changing_the_password_keeps_every_session(client: AsyncClient) -> None:
    person = await sign_up(client)

    async with open_browser() as phone:
        await sign_in(phone, email=person.email, password=person.password)

        r = await change_password(phone, current=person.password, new=NEW_PASSWORD)

        assert r.status_code == 204, r.text
        assert "set-cookie" not in r.headers
        assert (await refresh(phone)).status_code == 204
        assert (await refresh(client)).status_code == 204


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


async def test_blocked_person_makes_the_server_hash_nothing(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    person = await sign_up(client)
    for _ in range(10):
        r = await change_password(client, current="not-the-password", new=NEW_PASSWORD)
        assert r.status_code == 400

    def refuse_to_hash(*_: str) -> None:
        raise AssertionError("Hashed during a block")

    monkeypatch.setattr(service, "get_password_hash", refuse_to_hash)
    monkeypatch.setattr(service, "verify_password", refuse_to_hash)
    r = await change_password(client, current=person.password, new=NEW_PASSWORD)

    assert r.status_code == 429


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
