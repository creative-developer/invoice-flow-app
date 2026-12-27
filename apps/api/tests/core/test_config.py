import warnings
from typing import Any

import pytest
from pydantic import ValidationError

from app.core.config import Settings

GOOD_KEY = "k" * 32


def read_settings(**values: Any) -> Settings:
    defaults: dict[str, Any] = {
        "PROJECT_NAME": "Invoice App",
        "SECRET_KEY": GOOD_KEY,
        "FRONTEND_HOST": "https://app.example.com",
        "DATABASE_URL": "postgresql://app:long-password@db/app",
        "FASTAPI_ENV": None,
    }
    return Settings(_env_file=None, **{**defaults, **values})  # type: ignore[call-arg]


async def test_deployment_starts_with_its_own_secrets() -> None:
    assert read_settings().SECRET_KEY == GOOD_KEY


@pytest.mark.parametrize("env", [None, "development"])
@pytest.mark.parametrize(
    "default",
    [
        {"SECRET_KEY": "changethis"},
        {"DATABASE_URL": "postgresql://postgres:changethis@db/app"},
    ],
)
async def test_deployment_does_not_start_with_a_default_secret(
    env: str | None, default: dict[str, str]
) -> None:
    with pytest.raises(ValidationError, match="changethis"):
        read_settings(FASTAPI_ENV=env, **default)


async def test_deployment_does_not_start_with_a_short_key() -> None:
    with pytest.raises(ValidationError, match="at least 32"):
        read_settings(SECRET_KEY="k" * 31)


async def test_default_secret_is_only_a_warning_on_the_developers_machine() -> None:
    with warnings.catch_warnings(record=True) as caught:
        warnings.simplefilter("always")
        read_settings(
            FASTAPI_ENV="development",
            FRONTEND_HOST="http://localhost:3000",
            SECRET_KEY="changethis",
        )
    assert len(caught) == 1
