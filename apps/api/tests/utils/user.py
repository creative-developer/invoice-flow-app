from dataclasses import dataclass
from http.cookies import SimpleCookie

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


async def use_up_the_sign_up_limit(
    client: AsyncClient, headers: dict[str, str] | None = None
) -> None:
    client.headers.update(headers or {})
    for _ in range(10):
        r = await send_sign_up(client, email=random_email())
        assert r.status_code == 201, r.text


async def read_me(client: AsyncClient) -> Response:
    return await client.get(f"{settings.API_V1_STR}/me")


def read_cookies(response: Response) -> SimpleCookie:
    """The cookies this response sets, with their attributes."""
    cookies = SimpleCookie()
    for header in response.headers.get_list("set-cookie"):
        cookies.load(header)
    return cookies


async def sign_in(
    client: AsyncClient, *, email: str, password: str, remember_me: bool | None = None
) -> Response:
    form: dict[str, str | bool] = {"email": email, "password": password}
    if remember_me is not None:
        form["remember_me"] = remember_me
    return await client.post(f"{settings.API_V1_STR}/auth/sign-in", json=form)


async def refresh(client: AsyncClient, *, token: str | None = None) -> Response:
    """Renew the client's session, or the one of an older token if it is given."""
    # Not taken from the client's cookies, where the two would be sent together
    headers = {"Cookie": f"refresh_token={token}"} if token else None
    return await client.post(f"{settings.API_V1_STR}/auth/refresh", headers=headers)


async def sign_out(client: AsyncClient) -> Response:
    return await client.post(f"{settings.API_V1_STR}/auth/sign-out")


def assert_not_signed_in(r: Response) -> None:
    assert r.status_code == 401
    assert r.json()["code"] == "not_signed_in"


async def sign_out_on_all_devices(client: AsyncClient) -> Response:
    return await client.post(f"{settings.API_V1_STR}/auth/sign-out-on-all-devices")


async def sign_out_on_other_devices(client: AsyncClient) -> Response:
    return await client.post(f"{settings.API_V1_STR}/auth/sign-out-on-other-devices")


async def change_password(client: AsyncClient, *, current: str, new: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/change-password",
        json={"current_password": current, "new_password": new},
    )


async def change_name(client: AsyncClient, name: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/change-name", json={"name": name}
    )


async def confirm(client: AsyncClient, token: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/confirm-email", json={"token": token}
    )
