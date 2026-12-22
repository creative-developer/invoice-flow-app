import asyncio
import logging

from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import engine, init_db

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


async def init() -> None:
    async with AsyncSession(engine) as session:
        await init_db(session)
    # Close the pool while its event loop is still running
    await engine.dispose()


def main() -> None:
    logger.info("Creating initial data")
    asyncio.run(init())
    logger.info("Initial data created")


if __name__ == "__main__":
    main()
