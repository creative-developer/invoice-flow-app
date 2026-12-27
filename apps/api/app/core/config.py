import warnings
from typing import Literal, Self
from urllib.parse import urlsplit

from pydantic import (
    EmailStr,
    HttpUrl,
    PostgresDsn,
    computed_field,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        # Repo-root .env file (two levels above apps/api/)
        env_file="../../.env",
        env_ignore_empty=True,
        extra="ignore",
        # The input holds secrets, and an error at start goes to the logs
        hide_input_in_errors=True,
    )
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str
    FRONTEND_HOST: str = "http://localhost:3000"
    # The one header in which the host itself writes the client's address. Not needed
    # when the proxy's addresses are known: uvicorn reads those in FORWARDED_ALLOW_IPS,
    # which is here only to refuse the two together.
    CLIENT_IP_HEADER: str | None = None
    FORWARDED_ALLOW_IPS: str | None = None
    FASTAPI_ENV: Literal["development"] | None = None

    PROJECT_NAME: str
    SENTRY_DSN: HttpUrl | None = None
    DATABASE_URL: PostgresDsn

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _use_asyncpg_driver(cls, value: str | PostgresDsn) -> str:
        database_url = str(value)
        for scheme in ("postgres://", "postgresql://"):
            if database_url.startswith(scheme):
                return database_url.replace(scheme, "postgresql+asyncpg://", 1)
        return database_url

    SMTP_TLS: bool = True
    SMTP_SSL: bool = False
    SMTP_PORT: int = 587
    SMTP_HOST: str | None = None
    SMTP_USER: str | None = None
    SMTP_PASSWORD: str | None = None
    EMAILS_FROM_EMAIL: EmailStr | None = None
    EMAILS_FROM_NAME: str | None = None

    @model_validator(mode="after")
    def _set_default_emails_from(self) -> Self:
        if not self.EMAILS_FROM_NAME:
            self.EMAILS_FROM_NAME = self.PROJECT_NAME
        return self

    @computed_field  # type: ignore[prop-decorator]
    @property
    def emails_enabled(self) -> bool:
        return bool(self.SMTP_HOST and self.EMAILS_FROM_EMAIL)

    @model_validator(mode="after")
    def _enforce_one_source_of_client_ip(self) -> Self:
        # Without the header, the address that uvicorn took from a proxy would be counted
        if self.CLIENT_IP_HEADER and self.FORWARDED_ALLOW_IPS:
            raise ValueError("Set CLIENT_IP_HEADER or FORWARDED_ALLOW_IPS, not both")
        return self

    @property
    def _is_local(self) -> bool:
        # A deployment may have copied FASTAPI_ENV=development from .env.example
        host = urlsplit(self.FRONTEND_HOST).hostname
        return host in ("localhost", "127.0.0.1", "::1")

    def _check_default_secret(self, var_name: str, value: str | None) -> None:
        if value == "changethis":
            message = (
                f'The value of {var_name} is "changethis", '
                "for security, please change it, at least for deployments."
            )
            if self.FASTAPI_ENV == "development" and self._is_local:
                warnings.warn(message, stacklevel=1)
            else:
                raise ValueError(message)

    @model_validator(mode="after")
    def _enforce_non_default_secrets(self) -> Self:
        self._check_default_secret("SECRET_KEY", self.SECRET_KEY)
        for host in self.DATABASE_URL.hosts():
            self._check_default_secret("DATABASE_URL password", host["password"])

        # Whoever guesses the key can sign in as anyone
        if self.FASTAPI_ENV != "development" and len(self.SECRET_KEY) < 32:
            raise ValueError("SECRET_KEY must have at least 32 characters")
        return self


settings = Settings()  # type: ignore # ty: ignore[unused-ignore-comment]
