import re

from httpx import AsyncClient

from app.core.config import settings
from tests.conftest import SentEmail
from tests.utils.user import sign_in, sign_up
from tests.utils.utils import random_email, random_lower_string

RECOVERY_ANSWER = {
    "message": "If that email is registered, we sent a password recovery link"
}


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
    assert old.status_code == 401
    new = await sign_in(client, email=person.email, password=new_password)
    assert new.status_code == 204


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
