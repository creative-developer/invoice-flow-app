from httpx import AsyncClient

from app.core.config import settings
from tests.utils.user import auth_headers, sign_in, sign_up
from tests.utils.utils import random_email, random_lower_string


async def test_register_user(client: AsyncClient) -> None:
    email = random_email()
    r = await client.post(
        f"{settings.API_V1_STR}/users/signup",
        json={"email": email, "password": "a-long-password", "full_name": "Anna"},
    )

    assert r.status_code == 200
    created = r.json()
    assert set(created) == {"id", "email", "full_name", "created_at"}
    assert created["email"] == email
    assert created["full_name"] == "Anna"

    signed_in = await sign_in(client, email=email, password="a-long-password")
    assert signed_in.status_code == 200


async def test_register_user_already_exists(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await client.post(
        f"{settings.API_V1_STR}/users/signup",
        json={"email": person.email, "password": random_lower_string()},
    )

    assert r.status_code == 400
    assert r.json()["detail"] == "The user with this email already exists in the system"


async def test_read_user_me(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await client.get(
        f"{settings.API_V1_STR}/users/me", headers=await auth_headers(client, person)
    )

    assert r.status_code == 200
    me = r.json()
    assert set(me) == {"id", "email", "full_name", "created_at"}
    assert me["email"] == person.email
    assert me["full_name"] == person.full_name


async def test_read_user_me_without_token(client: AsyncClient) -> None:
    r = await client.get(f"{settings.API_V1_STR}/users/me")
    assert r.status_code == 401


async def test_read_user_me_invalid_token(client: AsyncClient) -> None:
    r = await client.get(
        f"{settings.API_V1_STR}/users/me", headers={"Authorization": "Bearer invalid"}
    )
    assert r.status_code == 403
    assert r.json()["detail"] == "Could not validate credentials"


async def test_update_password_me(client: AsyncClient) -> None:
    person = await sign_up(client)
    new_password = random_lower_string()

    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        headers=await auth_headers(client, person),
        json={"current_password": person.password, "new_password": new_password},
    )

    assert r.status_code == 200
    assert r.json()["message"] == "Password updated successfully"
    old = await sign_in(client, email=person.email, password=person.password)
    assert old.status_code == 400
    new = await sign_in(client, email=person.email, password=new_password)
    assert new.status_code == 200


async def test_update_password_me_incorrect_password(client: AsyncClient) -> None:
    person = await sign_up(client)

    r = await client.patch(
        f"{settings.API_V1_STR}/users/me/password",
        headers=await auth_headers(client, person),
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
        headers=await auth_headers(client, person),
        json={"current_password": person.password, "new_password": person.password},
    )

    assert r.status_code == 400
    assert r.json()["detail"] == "New password cannot be the same as the current one"
