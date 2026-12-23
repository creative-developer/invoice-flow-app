"""Whose attempts are counted together, seen through the sign-up limit."""

from collections.abc import AsyncGenerator

import pytest
from httpx import AsyncClient
from uvicorn.middleware.proxy_headers import ProxyHeadersMiddleware

from app.core.config import settings
from app.main import app
from tests.conftest import open_browser
from tests.utils.user import send_sign_up
from tests.utils.utils import random_email

PROXY = "192.0.2.10"


async def use_up_the_limit(
    client: AsyncClient, headers: dict[str, str] | None = None
) -> None:
    client.headers.update(headers or {})
    for _ in range(10):
        r = await send_sign_up(client, email=random_email())
        assert r.status_code == 201, r.text


async def is_over_the_limit(
    client: AsyncClient, headers: dict[str, str] | None = None
) -> bool:
    client.headers.update(headers or {})
    r = await send_sign_up(client, email=random_email())
    assert r.status_code in (201, 429), r.text
    return r.status_code == 429


@pytest.fixture
def client_ip_header(monkeypatch: pytest.MonkeyPatch) -> str:
    """The deployment's host writes the client's address in this header."""
    monkeypatch.setattr(settings, "CLIENT_IP_HEADER", "Fly-Client-IP")
    return "Fly-Client-IP"


@pytest.fixture
async def behind_proxy() -> AsyncGenerator[AsyncClient]:
    """What the proxy passes on, when the server is run with
    FORWARDED_ALLOW_IPS set to the proxy's address."""
    server = ProxyHeadersMiddleware(app, trusted_hosts=PROXY)  # type: ignore[arg-type]
    async with open_browser(ip=PROXY, server=server) as c:
        yield c


@pytest.mark.usefixtures("clock")
@pytest.mark.parametrize(
    ("one", "other", "together"),
    [
        ("203.0.113.1", "203.0.113.2", False),
        ("2001:db8:1:1::1", "2001:db8:1:1:ffff:ffff:ffff:ffff", True),
        ("2001:db8:2:1::1", "2001:db8:2:2::1", False),
        ("203.0.113.3", "::ffff:203.0.113.3", True),
        ("::ffff:203.0.113.4", "::ffff:203.0.113.5", False),
    ],
)
async def test_ipv4_counts_by_address_and_ipv6_by_64_prefix(
    one: str, other: str, together: bool
) -> None:
    async with open_browser(ip=one) as first, open_browser(ip=other) as second:
        await use_up_the_limit(first)

        assert await is_over_the_limit(second) is together


@pytest.mark.usefixtures("clock")
@pytest.mark.parametrize(
    "header",
    ["X-Forwarded-For", "X-Real-IP", "Forwarded", "Fly-Client-IP", "CF-Connecting-IP"],
)
async def test_forged_address_does_not_avoid_the_limit(
    client: AsyncClient, header: str
) -> None:
    await use_up_the_limit(client)

    value = "for=6.6.6.6" if header == "Forwarded" else "6.6.6.6"
    assert await is_over_the_limit(client, {header: value})


@pytest.mark.usefixtures("clock")
async def test_header_of_the_host_gives_the_address(client_ip_header: str) -> None:
    async with open_browser(ip=PROXY) as host:
        await use_up_the_limit(host, {client_ip_header: "203.0.113.20"})

        assert await is_over_the_limit(host, {"X-Forwarded-For": "6.6.6.6"})
        assert not await is_over_the_limit(host, {client_ip_header: "203.0.113.21"})


@pytest.mark.usefixtures("clock")
async def test_header_without_one_valid_address_is_ignored(
    client: AsyncClient, client_ip_header: str
) -> None:
    # The connection's address is counted instead
    await use_up_the_limit(client)

    for value in ("junk", "", "6.6.6.6, 7.7.7.7", "6.6.6.6/8"):
        assert await is_over_the_limit(client, {client_ip_header: value})
    # Sent twice, so one of them may be forged
    r = await client.post(
        f"{settings.API_V1_STR}/auth/sign-up",
        json={"name": "Anna", "email": random_email(), "password": "a-long-password"},
        headers=[
            *((k, v) for k, v in client.headers.items() if k == "origin"),
            (client_ip_header, "6.6.6.6"),
            (client_ip_header, "7.7.7.7"),
        ],
    )
    assert r.status_code == 429


@pytest.mark.usefixtures("clock")
async def test_configured_proxy_gives_the_address(behind_proxy: AsyncClient) -> None:
    await use_up_the_limit(behind_proxy, {"X-Forwarded-For": "203.0.113.30"})

    # A proxy keeps what the client sent on the left and adds the real address
    forged = {"X-Forwarded-For": "6.6.6.6, 203.0.113.30"}
    assert await is_over_the_limit(behind_proxy, forged)
    other = {"X-Forwarded-For": "203.0.113.31"}
    assert not await is_over_the_limit(behind_proxy, other)


@pytest.mark.usefixtures("clock")
async def test_different_values_that_are_not_addresses_count_together(
    behind_proxy: AsyncClient,
) -> None:
    await use_up_the_limit(behind_proxy, {"X-Forwarded-For": "junk"})

    assert await is_over_the_limit(behind_proxy, {"X-Forwarded-For": "rubbish"})


@pytest.mark.usefixtures("clock")
@pytest.mark.parametrize(
    ("ip", "logged"),
    [("203.0.113.40", "203.0.113.40"), ("2001:db8:4:1::1", "2001:db8:4:1::/64")],
)
async def test_counted_address_is_logged_when_the_limit_is_hit(
    caplog: pytest.LogCaptureFixture, ip: str, logged: str
) -> None:
    async with open_browser(ip=ip) as c:
        await use_up_the_limit(c)
        assert logged not in caplog.text

        assert await is_over_the_limit(c)

    [record] = [r for r in caplog.records if logged in r.getMessage()]
    assert record.levelname == "WARNING"
