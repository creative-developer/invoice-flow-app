from fastapi import APIRouter

from app.api.routes import utils
from app.modules.auth import public as auth

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(utils.router)
