import runpy
from datetime import UTC, datetime
from math import inf

import jwt
import pytest
from httpx import AsyncClient

from app.core.config import settings
from app.modules.auth.security import read_access_token
from tests.conftest import open_browser


async def test_huge_request_is_refused(client: AsyncClient) -> None:
    r = await client.post(
        f"{settings.API_V1_STR}/auth/sign-in",
        content=b" " * (64 * 1024 + 1),
        headers={"Content-Type": "application/json"},
    )
    assert r.status_code == 413


@pytest.mark.parametrize(("env", "status"), [("development", 200), (None, 404)])
async def test_docs_are_only_for_development(
    monkeypatch: pytest.MonkeyPatch, env: str | None, status: int
) -> None:
    monkeypatch.setattr(settings, "FASTAPI_ENV", env)
    monkeypatch.setattr(settings, "SENTRY_DSN", None)
    fresh_app = runpy.run_module("app.main")["app"]

    async with open_browser(server=fresh_app) as browser:
        for path in ("/docs", "/redoc", f"{settings.API_V1_STR}/openapi.json"):
            assert (await browser.get(path)).status_code == status, path


@pytest.mark.parametrize("exp", [inf, [1], None, "soon"])
async def test_token_with_a_strange_expiry_is_not_valid(exp: object) -> None:
    person = "7c9e6679-7425-40de-944b-e07fc1f90ae7"
    token = jwt.encode(
        {"exp": exp, "sub": person, "sid": person}, settings.SECRET_KEY, "HS256"
    )
    assert read_access_token(token, now=datetime.now(UTC)) is None
