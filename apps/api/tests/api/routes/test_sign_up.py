import asyncio
from typing import Any

import pytest
from httpx import AsyncClient

from app.core.config import settings
from app.modules.auth import email_domains
from tests.conftest import open_browser
from tests.utils.user import read_me, send_sign_up, sign_in, sign_up
from tests.utils.utils import random_email, random_lower_string


async def test_new_person_is_signed_in_and_owns_a_workspace(
    client: AsyncClient,
) -> None:
    email = random_email()

    r = await send_sign_up(client, name="Anna", email=email)
    assert r.status_code == 201, r.text

    me = await read_me(client)
    assert me.status_code == 200, me.text
    body = me.json()
    assert body["name"] == "Anna"
    assert body["email"] == email
    assert body["email_confirmed"] is False
    [workspace] = body["workspaces"]
    assert workspace["name"] == "Anna's workspace"
    assert workspace["role"] == "owner"
    assert r.json() == body


@pytest.mark.parametrize(
    ("password", "code"),
    [
        ("7-chars", "password_too_short"),
        ("x" * 129, "password_too_long"),
        ("password123", "password_too_common"),
        ("PassWord123", "password_too_common"),
    ],
)
async def test_refused_password_leaves_nothing_behind(
    client: AsyncClient, password: str, code: str
) -> None:
    email = random_email()

    r = await send_sign_up(client, email=email, password=password)

    assert r.status_code == 422
    assert r.json()["code"] == code
    assert password not in r.text
    assert (await read_me(client)).status_code == 401
    assert (await send_sign_up(client, email=email)).status_code == 201


@pytest.mark.parametrize("password", ["8-chars!", "x" * 128])
async def test_password_length_limits_are_inclusive(
    client: AsyncClient, password: str
) -> None:
    r = await send_sign_up(client, email=random_email(), password=password)

    assert r.status_code == 201


async def test_taken_email_is_refused_in_any_letter_case(client: AsyncClient) -> None:
    person = await sign_up(client)

    async with open_browser() as stranger:
        r = await send_sign_up(stranger, email=person.email.upper())

        assert r.status_code == 409
        assert r.json()["code"] == "email_taken"
        assert (await read_me(stranger)).status_code == 401


async def test_simultaneous_sign_ups_with_one_email_give_one_person() -> None:
    email = random_email()
    async with open_browser() as one, open_browser() as two:
        first, second = await asyncio.gather(
            send_sign_up(one, email=email), send_sign_up(two, email=email.upper())
        )

    created, refused = sorted([first, second], key=lambda r: r.status_code)
    assert created.status_code == 201
    assert refused.status_code == 409
    assert refused.json()["code"] == "email_taken"


@pytest.mark.parametrize(
    ("change", "field"),
    [
        ({"name": None}, "name"),
        ({"name": "   "}, "name"),
        ({"name": "x" * 256}, "name"),
        ({"name": "An\x00na"}, "name"),
        ({"email": None}, "email"),
        ({"email": "not-an-email"}, "email"),
        ({"password": None}, "password"),
    ],
)
async def test_invalid_form_names_the_wrong_field(
    client: AsyncClient, change: dict[str, Any], field: str
) -> None:
    form = {"name": "Anna", "email": random_email(), "password": "a-long-password"}
    form = {k: v for k, v in {**form, **change}.items() if v is not None}

    r = await client.post(f"{settings.API_V1_STR}/auth/sign-up", json=form)

    assert r.status_code == 422
    assert r.json()["code"] == "invalid_request"
    assert r.json()["fields"] == [field]
    # The answer must not repeat what was typed, which may be a password
    assert "a-long-password" not in r.text


async def test_password_with_a_broken_character_is_refused(
    client: AsyncClient,
) -> None:
    # Half of a surrogate pair is valid JSON but cannot be encoded for hashing
    r = await client.post(
        f"{settings.API_V1_STR}/auth/sign-up",
        content=r'{"name": "Anna", "email": "anna@example.com", "password": "\ud800-long-password"}',
        headers={"Content-Type": "application/json"},
    )

    assert r.status_code == 422
    assert r.json()["code"] == "invalid_request"
    assert r.json()["fields"] == ["password"]


async def test_spaces_around_the_name_are_dropped(client: AsyncClient) -> None:
    r = await send_sign_up(client, email=random_email(), name="  Anna  ")

    assert r.json()["name"] == "Anna"
    assert r.json()["workspaces"][0]["name"] == "Anna's workspace"


@pytest.mark.parametrize(
    "domain",
    [
        "mailinator.com",
        "MAILINATOR.com",
        "inbox.mailinator.com",
        "a.b.mailinator.com",
    ],
)
async def test_temporary_address_is_refused_and_leaves_nothing_behind(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch, domain: str
) -> None:
    email = f"{random_lower_string()}@{domain}"

    r = await send_sign_up(client, email=email)

    assert r.status_code == 422
    assert r.json()["code"] == "disposable_email"
    assert (await read_me(client)).status_code == 401
    # Once the domain is allowed, the email is still free
    monkeypatch.setattr(email_domains, "EXCEPTIONS", frozenset({"mailinator.com"}))
    assert (await send_sign_up(client, email=email)).status_code == 201


async def test_temporary_domain_in_another_alphabet_is_refused(
    client: AsyncClient,
) -> None:
    # The list has it as xn--yaho-sqa.com
    r = await send_sign_up(client, email=f"{random_lower_string()}@yahóo.com")

    assert r.json()["code"] == "disposable_email"


async def test_exceptions_list_overrides_the_package(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(email_domains, "EXCEPTIONS", frozenset({"mailinator.com"}))

    for domain in ("mailinator.com", "inbox.mailinator.com"):
        email = f"{random_lower_string()}@{domain}"
        assert (await send_sign_up(client, email=email)).status_code == 201
    other = f"{random_lower_string()}@yopmail.com"
    assert (await send_sign_up(client, email=other)).status_code == 422


@pytest.mark.parametrize(
    "domain", ["privaterelay.appleid.com", "icloud.com", "mozmail.com", "duck.com"]
)
async def test_forwarding_address_is_accepted(client: AsyncClient, domain: str) -> None:
    r = await send_sign_up(client, email=f"{random_lower_string()}@{domain}")

    assert r.status_code == 201


async def test_domain_listed_later_does_not_affect_existing_people(
    client: AsyncClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    email = f"{random_lower_string()}@mailinator.com"
    with monkeypatch.context() as not_listed_yet:
        not_listed_yet.setattr(
            email_domains, "EXCEPTIONS", frozenset({"mailinator.com"})
        )
        r = await send_sign_up(client, email=email, password="a-long-password")
        assert r.status_code == 201

    assert (await read_me(client)).status_code == 200
    r = await sign_in(client, email=email, password="a-long-password")
    assert r.status_code == 200
