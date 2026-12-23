from httpx import AsyncClient

from app.core.config import settings
from tests.utils.user import sign_in, sign_up
from tests.utils.utils import random_lower_string


async def test_update_password_me(client: AsyncClient) -> None:
    person = await sign_up(client)
    new_password = random_lower_string()

    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        json={"current_password": person.password, "new_password": new_password},
    )

    assert r.status_code == 200
    assert r.json()["message"] == "Password updated successfully"
    old = await sign_in(client, email=person.email, password=person.password)
    assert old.status_code == 401
    new = await sign_in(client, email=person.email, password=new_password)
    assert new.status_code == 204


async def test_update_password_me_incorrect_password(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        json={
            "current_password": random_lower_string(),
            "new_password": random_lower_string(),
        },
    )

    assert r.status_code == 400
    assert r.json()["detail"] == "Incorrect password"


async def test_update_password_me_same_password(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        json={"current_password": person.password, "new_password": person.password},
    )

    assert r.status_code == 400
    assert r.json()["detail"] == "New password cannot be the same as the current one"


async def test_update_password_me_needs_a_session(client: AsyncClient) -> None:
    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        json={
            "current_password": random_lower_string(),
            "new_password": random_lower_string(),
        },
    )

    assert r.status_code == 401
    assert r.json()["code"] == "not_signed_in"
