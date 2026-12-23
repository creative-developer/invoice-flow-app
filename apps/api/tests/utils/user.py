from dataclasses import dataclass

from httpx import AsyncClient, Response

from app.core.config import settings
from tests.utils.utils import random_email, random_lower_string


@dataclass
class Person:
    """Someone who has signed up, with what they need to sign in."""

    email: str
    password: str
    name: str


async def send_sign_up(
    client: AsyncClient,
    *,
    email: str,
    name: str = "Anna",
    password: str = "a-long-password",
) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/sign-up",
        json={"name": name, "email": email, "password": password},
    )


async def sign_up(client: AsyncClient) -> Person:
    """Sign up a new person. The client is then signed in as them."""
    person = Person(
        email=random_email(),
        password=random_lower_string(),
        name=random_lower_string(),
    )
    r = await send_sign_up(
        client, email=person.email, name=person.name, password=person.password
    )
    assert r.status_code == 201, r.text
    return person


async def read_me(client: AsyncClient) -> Response:
    return await client.get(f"{settings.API_V1_STR}/me")


async def sign_in(client: AsyncClient, *, email: str, password: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/login/access-token",
        data={"username": email, "password": password},
    )


async def auth_headers(client: AsyncClient, person: Person) -> dict[str, str]:
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
