import pytest
from httpx import AsyncClient
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import AsyncEngine

from app.modules.auth import security, service
from tests.conftest import SentEmail
from tests.utils.reset import NEW_PASSWORD, get_reset_token, reset
from tests.utils.user import change_password, sign_in, sign_up


async def test_database_error_does_not_show_the_values(engine: AsyncEngine) -> None:
    async with engine.connect() as connection:
        with pytest.raises(DBAPIError) as error:
            await connection.execute(
                text("SELECT CAST(:email AS text) FROM missing_table"),
                {"email": "anna@example.com"},
            )

    assert "missing_table" in str(error.value)
    assert "anna@example.com" not in str(error.value)


async def test_stuck_requests_let_go_of_the_database(engine: AsyncEngine) -> None:
    async with engine.connect() as connection:
        for name in (
            "statement_timeout",
            "lock_timeout",
            "idle_in_transaction_session_timeout",
        ):
            value = await connection.scalar(text(f"SHOW {name}"))
            assert value not in (None, "0"), name


async def test_hashing_a_password_holds_no_connection(
    client: AsyncClient,
    engine: AsyncEngine,
    outbox: list[SentEmail],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    in_use: list[int] = []
    real_hash, real_verify = security.get_password_hash, security.verify_password

    def count_connections() -> None:
        in_use.append(engine.sync_engine.pool.checkedout())  # type: ignore[attr-defined]

    def watched_hash(password: str) -> str:
        count_connections()
        return real_hash(password)

    def watched_verify(password: str, hashed: str) -> tuple[bool, str | None]:
        count_connections()
        return real_verify(password, hashed)

    monkeypatch.setattr(service, "get_password_hash", watched_hash)
    monkeypatch.setattr(service, "verify_password", watched_verify)
    idle = engine.sync_engine.pool.checkedout()  # type: ignore[attr-defined]

    person = await sign_up(client)
    await sign_in(client, email=person.email, password=person.password)
    r = await change_password(client, current=person.password, new=NEW_PASSWORD)
    assert r.status_code == 204
    token = await get_reset_token(client, outbox, person.email)
    assert (await reset(client, token)).status_code == 204

    # Sign-up, sign-in, both passwords of the change, reset
    assert in_use == [idle] * 5
