import pytest
from httpx import AsyncClient, Response

from app.core.config import settings
from tests.utils.user import assert_not_signed_in, read_me, sign_up


async def change_name(client: AsyncClient, name: str) -> Response:
    return await client.post(
        f"{settings.API_V1_STR}/auth/change-name", json={"name": name}
    )


async def test_changed_name_shows_and_the_workspace_keeps_its_name(
    client: AsyncClient,
) -> None:
    await sign_up(client)
    before = (await read_me(client)).json()

    r = await change_name(client, "  Anna Berg  ")

    assert r.status_code == 204, r.text
    # The email and the workspace are as they were
    assert (await read_me(client)).json() == {**before, "name": "Anna Berg"}


@pytest.mark.parametrize("name", ["", "   ", "x" * 256, "An\x00na"])
async def test_refused_name_changes_nothing(client: AsyncClient, name: str) -> None:
    person = await sign_up(client)

    r = await change_name(client, name)

    assert r.status_code == 422
    assert r.json()["code"] == "invalid_request"
    assert r.json()["fields"] == ["name"]
    assert (await read_me(client)).json()["name"] == person.name


async def test_changing_the_name_needs_a_signed_in_person(client: AsyncClient) -> None:
    assert_not_signed_in(await change_name(client, "Anna"))
