from fastapi import Request, status

from app.core.config import settings
from app.core.errors import ErrorCode, Refusal

SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


class ForeignOrigin(Refusal):
    status_code = status.HTTP_403_FORBIDDEN
    code = ErrorCode.FOREIGN_ORIGIN
    message = "The Origin header must be the address of the web app"


async def require_our_origin(request: Request) -> None:
    """Refuse a data-changing request that another site made with our cookies."""
    if request.method in SAFE_METHODS:
        return
    if request.headers.get("origin") != settings.FRONTEND_HOST:
        raise ForeignOrigin
