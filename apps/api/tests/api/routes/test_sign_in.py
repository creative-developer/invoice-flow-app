import time

import pytest
from httpx import AsyncClient
from pwdlib.hashers.bcrypt import BcryptHasher
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from tests.conftest import open_browser
from tests.utils.user import read_cookies, read_me, sign_in, sign_up
from tests.utils.utils import random_email

DAY = 24 * 60 * 60


@pytest.mark.parametrize(
    ("remember_me", "refresh_token_lifetime"),
    [(None, DAY), (False, DAY), (True, 30 * DAY)],
)
async def test_sign_in_sets_the_session_cookies(
    client: AsyncClient, remember_me: bool | None, refresh_token_lifetime: int
) -> None:
    person = await sign_up(client)

    async with open_browser() as other_device:
        r = await sign_in(
            other_device,
            email=person.email,
            password=person.password,
            remember_me=remember_me,
        )

        assert r.status_code == 204, r.text
        cookies = read_cookies(r)
        assert set(cookies) == {"access_token", "refresh_token"}
        assert cookies["access_token"]["max-age"] == str(10 * 60)
        assert cookies["refresh_token"]["max-age"] == str(refresh_token_lifetime)
        for cookie in cookies.values():
            assert cookie["httponly"]
            assert cookie["secure"]
            assert cookie["samesite"] == "lax"
        me = await read_me(other_device)
        assert me.status_code == 200
        assert me.json()["email"] == person.email


async def test_letter_case_of_the_email_does_not_matter(client: AsyncClient) -> None:
    person = await sign_up(client)

    async with open_browser() as other_device:
        r = await sign_in(
            other_device, email=person.email.upper(), password=person.password
        )

        assert r.status_code == 204
        assert (await read_me(other_device)).json()["email"] == person.email


async def test_wrong_email_and_wrong_password_get_the_same_answer(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)

    async with open_browser() as stranger:
        wrong_password = await sign_in(
            stranger, email=person.email, password="not-the-password"
        )
        wrong_email = await sign_in(
            stranger, email=random_email(), password="not-the-password"
        )

        assert wrong_password.status_code == wrong_email.status_code == 401
        assert wrong_password.json()["code"] == "wrong_email_or_password"
        assert wrong_password.content == wrong_email.content
        assert wrong_password.headers == wrong_email.headers
        assert (await read_me(stranger)).status_code == 401


async def test_timing_does_not_reveal_a_known_email(client: AsyncClient) -> None:
    person = await sign_up(client)

    async def fastest_refusal(email: str) -> float:
        times = []
        for _ in range(5):
            started_at = time.perf_counter()
            await sign_in(client, email=email, password="not-the-password")
            times.append(time.perf_counter() - started_at)
        return min(times)

    known = await fastest_refusal(person.email)
    unknown = await fastest_refusal(random_email())

    # Skipping the slow password check would make one of them many times faster
    assert 1 / 3 < known / unknown < 3


async def test_sign_in_replaces_bcrypt_hash(
    client: AsyncClient, db: AsyncSession
) -> None:
    person = await sign_up(client)
    # The API only creates argon2 hashes, so an old one has to be put in place here
    await db.execute(
        text('UPDATE "user" SET hashed_password = :hash WHERE email = :email'),
        {"hash": BcryptHasher().hash(person.password), "email": person.email},
    )
    await db.commit()

    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 204

    # No response shows which hash is stored, so this one check reads the table
    stored_hash = await db.scalar(
        text('SELECT hashed_password FROM "user" WHERE email = :email'),
        {"email": person.email},
    )
    assert stored_hash.startswith("$argon2")
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 204
