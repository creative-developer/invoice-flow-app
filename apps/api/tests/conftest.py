from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import Engine, make_url, text
from sqlmodel import Session, SQLModel, create_engine

from app.api.deps import get_db
from app.core.config import settings
from app.core.db import init_db
from app.main import app
from tests.utils.user import authentication_token_from_email
from tests.utils.utils import get_superuser_token_headers

# Tests never touch the database the app is configured with: they run against
# a sibling database named "<name>_test", recreated from scratch on every run.
APP_DATABASE_URL = make_url(str(settings.DATABASE_URL))
TEST_DATABASE_URL = APP_DATABASE_URL.set(database=f"{APP_DATABASE_URL.database}_test")


def recreate_test_database() -> None:
    name = TEST_DATABASE_URL.database
    if not name or not name.endswith("_test"):
        raise RuntimeError(f"Refusing to reset {name!r}: not a test database")
    server = create_engine(
        TEST_DATABASE_URL.set(database="postgres"), isolation_level="AUTOCOMMIT"
    )
    with server.connect() as conn:
        conn.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        conn.execute(text(f'CREATE DATABASE "{name}"'))
    server.dispose()


@pytest.fixture(scope="session")
def engine() -> Generator[Engine]:
    recreate_test_database()
    test_engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    SQLModel.metadata.create_all(test_engine)
    yield test_engine
    test_engine.dispose()


@pytest.fixture(scope="session", autouse=True)
def db(engine: Engine) -> Generator[Session]:
    def get_test_db() -> Generator[Session]:
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_db] = get_test_db
    with Session(engine) as session:
        init_db(session)
        yield session
    app.dependency_overrides.clear()


@pytest.fixture(scope="module")
def client() -> Generator[TestClient]:
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def superuser_token_headers(client: TestClient) -> dict[str, str]:
    return get_superuser_token_headers(client)


@pytest.fixture(scope="module")
def normal_user_token_headers(client: TestClient, db: Session) -> dict[str, str]:
    return authentication_token_from_email(
        client=client, email=settings.EMAIL_TEST_USER, db=db
    )
