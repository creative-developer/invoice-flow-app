import asyncio
from datetime import timedelta

import pytest
from httpx import AsyncClient

from tests.conftest import Clock, SentEmail, open_browser
from tests.utils.reset import NEW_PASSWORD, get_reset_token, reset
from tests.utils.user import (
    change_password,
    read_me,
    refresh,
    send_sign_up,
    sign_in,
    sign_up,
)
from tests.utils.utils import (
    assert_too_many_attempts,
    random_email,
    random_lower_string,
)

WRONG = "not-the-password"
HOUR = timedelta(hours=1)
DAY = timedelta(hours=24)


async def guess(email: str, times: int) -> None:
    """Wrong passwords for one email, each from its own IP."""
    for _ in range(times):
        async with open_browser() as stranger:
            r = await sign_in(stranger, email=email, password=WRONG)
            assert r.status_code == 401, r.text
            assert r.json()["code"] == "wrong_email_or_password"


@pytest.mark.parametrize("known", [True, False])
async def test_every_tenth_wrong_password_in_a_row_blocks_the_email(
    client: AsyncClient, clock: Clock, known: bool
) -> None:
    email = (await sign_up(client)).email if known else random_email()

    for block in (HOUR, DAY, DAY):
        # However slowly they come, they are still in a row
        await guess(email, 5)
        clock.advance(timedelta(days=40))
        await guess(email.upper(), 5)

        r = await sign_in(client, email=email, password=WRONG)
        assert_too_many_attempts(r, retry_after=block)
        clock.advance(block - timedelta(seconds=1))
        r = await sign_in(client, email=email.upper(), password=WRONG)
        assert_too_many_attempts(r, retry_after=timedelta(seconds=1))
        clock.advance(timedelta(seconds=1))


@pytest.mark.usefixtures("clock")
@pytest.mark.parametrize("known", [True, False])
async def test_every_spelling_of_an_email_shares_the_count_and_the_block(
    client: AsyncClient, outbox: list[SentEmail], known: bool
) -> None:
    name = random_lower_string()
    # PostgreSQL finds the same person by each of them. Python's lower() turns the
    # dotted capital into two characters, which would make it another email.
    plain, dotted = f"i{name}@example.com", f"\u0130{name}@example.com"
    password = "a-long-password"
    if known:
        r = await send_sign_up(client, email=dotted, password=password)
        assert r.status_code == 201
    await guess(plain, 5)
    await guess(dotted, 5)

    for email in (plain, dotted):
        r = await sign_in(client, email=email, password=password)
        assert_too_many_attempts(r, retry_after=HOUR)

    if known:
        token = await get_reset_token(client, outbox, plain)
        assert (await reset(client, token)).status_code == 204
        for email in (plain, dotted):
            r = await sign_in(client, email=email, password=NEW_PASSWORD)
            assert r.status_code == 204


async def test_block_refuses_the_correct_password_but_not_open_sessions(
    client: AsyncClient, clock: Clock
) -> None:
    person = await sign_up(client)
    await guess(person.email, 10)

    async with open_browser() as phone:
        # Refused attempts are not counted: neither the block nor the count grows
        for _ in range(11):
            r = await sign_in(phone, email=person.email, password=person.password)
            assert_too_many_attempts(r, retry_after=HOUR)
        assert (await read_me(phone)).status_code == 401
        assert (await read_me(client)).status_code == 200
        assert (await refresh(client)).status_code == 204

        clock.advance(HOUR)
        r = await sign_in(phone, email=person.email, password=person.password)
        assert r.status_code == 204


@pytest.mark.usefixtures("clock")
async def test_successful_sign_in_clears_the_count(client: AsyncClient) -> None:
    person = await sign_up(client)
    await guess(person.email, 9)

    r = await sign_in(client, email=person.email.upper(), password=person.password)
    assert r.status_code == 204

    await guess(person.email, 10)
    r = await sign_in(client, email=person.email, password=person.password)
    assert_too_many_attempts(r, retry_after=HOUR)


@pytest.mark.usefixtures("clock")
async def test_reset_clears_the_block_and_the_count(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    await guess(person.email, 10)

    token = await get_reset_token(client, outbox, person.email)
    assert (await reset(client, token)).status_code == 204

    # From the start again: the next block is the first one, not the second
    await guess(person.email, 9)
    r = await sign_in(client, email=person.email, password=NEW_PASSWORD)
    assert r.status_code == 204
    await guess(person.email, 10)
    r = await sign_in(client, email=person.email, password=NEW_PASSWORD)
    assert_too_many_attempts(r, retry_after=HOUR)


async def test_answers_are_identical_for_known_and_unknown_emails(
    client: AsyncClient, clock: Clock
) -> None:
    person = await sign_up(client)

    nobody = random_email()

    async with open_browser() as one, open_browser() as other:
        for _ in range(12):
            known = await sign_in(one, email=person.email, password=WRONG)
            unknown = await sign_in(other, email=nobody, password=WRONG)
            assert known.status_code == unknown.status_code
            assert known.content == unknown.content
            assert known.headers == unknown.headers
            clock.advance(timedelta(seconds=1))


@pytest.mark.usefixtures("clock")
async def test_wrong_current_password_counts_and_a_block_refuses_the_change(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)
    await guess(person.email, 9)

    r = await change_password(client, current=WRONG, new=NEW_PASSWORD)
    assert r.status_code == 400
    assert r.json()["code"] == "wrong_current_password"

    r = await change_password(client, current=person.password, new=NEW_PASSWORD)
    assert_too_many_attempts(r, retry_after=HOUR)
    async with open_browser() as phone:
        r = await sign_in(phone, email=person.email, password=person.password)
        assert_too_many_attempts(r, retry_after=HOUR)
    assert (await refresh(client)).status_code == 204


@pytest.mark.usefixtures("clock")
async def test_changing_the_password_does_not_clear_the_count(
    client: AsyncClient,
) -> None:
    person = await sign_up(client)
    await guess(person.email, 9)

    r = await change_password(client, current=person.password, new=NEW_PASSWORD)
    assert r.status_code == 204

    await guess(person.email, 1)
    r = await sign_in(client, email=person.email, password=NEW_PASSWORD)
    assert_too_many_attempts(r, retry_after=HOUR)


async def test_fifty_wrong_passwords_in_15_minutes_from_one_ip(
    clock: Clock, caplog: pytest.LogCaptureFixture
) -> None:
    ip = "198.51.100.38"
    async with open_browser(ip=ip) as one, open_browser(ip=ip) as two:
        person = await sign_up(one)
        r = await change_password(one, current=WRONG, new=NEW_PASSWORD)
        assert r.status_code == 400
        clock.advance(timedelta(minutes=5))
        for _ in range(49):
            r = await sign_in(two, email=random_email(), password=WRONG)
            assert r.status_code == 401
        assert ip not in caplog.text

        # Whichever email and password come next, and in both actions
        wait = timedelta(minutes=10)
        r = await sign_in(two, email=random_email(), password=WRONG)
        assert_too_many_attempts(r, retry_after=wait)
        assert ip in caplog.text
        r = await sign_in(two, email=person.email, password=person.password)
        assert_too_many_attempts(r, retry_after=wait)
        r = await change_password(one, current=person.password, new=NEW_PASSWORD)
        assert_too_many_attempts(r, retry_after=wait)

        async with open_browser() as elsewhere:
            r = await sign_in(elsewhere, email=person.email, password=person.password)
            assert r.status_code == 204

        clock.advance(wait)
        r = await sign_in(two, email=person.email, password=person.password)
        assert r.status_code == 204
        # The sign-in cleared the count of the email, not of the IP
        r = await sign_in(two, email=person.email, password=WRONG)
        assert r.status_code == 401
        r = await sign_in(two, email=person.email, password=person.password)
        assert_too_many_attempts(r, retry_after=timedelta(minutes=5))


@pytest.mark.usefixtures("clock")
@pytest.mark.parametrize("known", [True, False])
async def test_parallel_guesses_cannot_slip_past_the_block(
    client: AsyncClient, known: bool
) -> None:
    email = (await sign_up(client)).email if known else random_email()
    await guess(email, 7)
    strangers = [open_browser() for _ in range(8)]

    answers = await asyncio.gather(
        *(sign_in(stranger, email=email, password=WRONG) for stranger in strangers)
    )

    assert sorted(r.status_code for r in answers) == [401] * 3 + [429] * 5
    r = await sign_in(client, email=email, password=WRONG)
    assert_too_many_attempts(r, retry_after=HOUR)
    for stranger in strangers:
        await stranger.aclose()


@pytest.mark.usefixtures("clock")
async def test_parallel_guesses_cannot_slip_past_the_limit_for_one_ip(
    client: AsyncClient,
) -> None:
    for _ in range(47):
        await sign_in(client, email=random_email(), password=WRONG)

    answers = await asyncio.gather(
        *(sign_in(client, email=random_email(), password=WRONG) for _ in range(8))
    )

    assert sorted(r.status_code for r in answers) == [401] * 3 + [429] * 5


async def test_reset_during_simultaneous_sign_ins_does_not_fail(
    client: AsyncClient, outbox: list[SentEmail]
) -> None:
    person = await sign_up(client)
    token = await get_reset_token(client, outbox, person.email)
    devices = [open_browser() for _ in range(6)]

    answers = await asyncio.gather(
        reset(client, token),
        *(sign_in(d, email=person.email, password=person.password) for d in devices),
        *(sign_in(d, email=person.email, password=WRONG) for d in devices[:3]),
    )

    # A deadlock between them would be an error of the server
    assert answers[0].status_code == 204
    assert {r.status_code for r in answers[1:]} <= {204, 401}
    for device in devices:
        await device.aclose()
