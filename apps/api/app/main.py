from fastapi import FastAPI
from fastapi.routing import APIRoute
from starlette.middleware.cors import CORSMiddleware

from app.api.main import api_router
from app.core.config import settings
from app.core.errors import add_error_handlers
from app.core.sentry import init_sentry


def generate_operation_id(route: APIRoute) -> str:
    # Route function names are unique, so they make clean operationIds
    # (and clean function names in the generated TypeScript client).
    return route.name


if settings.SENTRY_DSN and settings.FASTAPI_ENV != "development":
    init_sentry(str(settings.SENTRY_DSN))

app = FastAPI(
    title=settings.PROJECT_NAME,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    generate_unique_id_function=generate_operation_id,
)

add_error_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.FRONTEND_HOST],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_STR)
