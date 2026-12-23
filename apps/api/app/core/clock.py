from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends


def get_now() -> datetime:
    return datetime.now(UTC)


# The time of the current request. Take it from here instead of calling
# datetime.now(), so that tests can move the clock.
Now = Annotated[datetime, Depends(get_now)]
