import re

from httpx import AsyncClient
from pwdlib.hashers.bcrypt import BcryptHasher
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from tests.conftest import SentEmail
from tests.utils.user import auth_headers, sign_in, sign_up
from tests.utils.utils import random_email, random_lower_string

RECOVERY_ANSWER = {
    "message": "If that email is registered, we sent a password recovery link"
}


async def test_get_access_token(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await sign_in(client, email=person.email, password=person.password)

    assert r.status_code == 200
    assert r.json()["access_token"]


async def test_wrong_password_and_unknown_email_get_the_same_answer(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)

    wrong_password = await sign_in(client, email=person.email, password="incorrect")
    unknown_email = await sign_in(client, email=random_email(), password="incorrect")

    assert wrong_password.status_code == unknown_email.status_code == 400
    assert wrong_password.json() == unknown_email.json()


async def test_use_access_token(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await client.post(
        f"{settings.API_V1_STR}/login/test-token",
        headers=await auth_headers(client, person),
    )

    assert r.status_code == 200
    assert r.json()["email"] == person.email


async def test_invalid_access_token_is_refused(client: AsyncClient) -> None:
    r = await client.post(
        f"{settings.API_V1_STR}/login/test-token",
        headers={"Authorization": "Bearer invalid"},
    )

    assert r.status_code == 403


async def test_recover_and_reset_password(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    outbox.clear()
    new_password = random_lower_string()

    r = await client.post(f"{settings.API_V1_STR}/password-recovery/{person.email}")
    assert r.status_code == 200
    assert r.json() == RECOVERY_ANSWER

    [email] = outbox
    assert email.to == person.email
    link = re.search(r"/reset-password\?token=([\w.-]+)", email.html)
    assert link

    r = await client.post(
        f"{settings.API_V1_STR}/reset-password/",
        json={"token": link[1], "new_password": new_password},
    )
    assert r.status_code == 200
    assert r.json() == {"message": "Password updated successfully"}

    old = await sign_in(client, email=person.email, password=person.password)
    assert old.status_code == 400
    new = await sign_in(client, email=person.email, password=new_password)
    assert new.status_code == 200


async def test_recover_password_unknown_email(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    r = await client.post(f"{settings.API_V1_STR}/password-recovery/{random_email()}")

    # The same answer as for a known email, so it does not reveal who signed up
    assert r.status_code == 200
    assert r.json() == RECOVERY_ANSWER
    assert outbox == []


async def test_reset_password_invalid_token(client: AsyncClient) -> None:
    r = await client.post(
        f"{settings.API_V1_STR}/reset-password/",
        json={"new_password": "a-long-password", "token": "invalid"},
    )

    assert r.status_code == 400
    assert r.json()["detail"] == "Invalid token"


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
    assert r.status_code == 200

    # No response shows which hash is stored, so this one check reads the table
    stored_hash = await db.scalar(
        text('SELECT hashed_password FROM "user" WHERE email = :email'),
        {"email": person.email},
    )
    assert stored_hash.startswith("$argon2")
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 200
