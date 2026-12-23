from dataclasses import dataclass

from httpx import AsyncClient, Response

from app.core.config import settings
from tests.utils.utils import random_email, random_lower_string


@dataclass
class Person:
    """Someone who has signed up, with what they need to sign in."""

    email: str
    password: str
    full_name: str


async def sign_up(client: AsyncClient) -> Person:
    person = Person(
        email=random_email(),
        password=random_lower_string(),
        full_name=random_lower_string(),
    )
    r = await client.post(
        f"{settings.API_V1_STR}/users/signup",
        json={
            "email": person.email,
            "password": person.password,
            "full_name": person.full_name,
        },
    )
    assert r.status_code == 200, r.text
    return person


async def sign_in(client: AsyncClient, *, email: str, password: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/login/access-token",
        data={"username": email, "password": password},
    )


async def auth_headers(client: AsyncClient, person: Person) -> dict[str, str]:
    r = await sign_in(client, email=person.email, password=person.password)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}
