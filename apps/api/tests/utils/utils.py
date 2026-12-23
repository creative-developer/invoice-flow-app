import random
import string
from datetime import timedelta

from httpx import Response


def random_lower_string() -> str:
    return "".join(random.choices(string.ascii_lowercase, k=32))


def random_email() -> str:
    return f"{random_lower_string()}@{random_lower_string()}.com"


def assert_too_many_attempts(r: Response, *, retry_after: timedelta) -> None:
    assert r.status_code == 429
    assert r.json()["code"] == "too_many_attempts"
    assert r.json()["retry_after"] == retry_after.total_seconds()
    assert r.headers["retry-after"] == str(r.json()["retry_after"])
