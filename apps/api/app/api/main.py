from fastapi import APIRouter, Depends

from app.api.routes import utils
from app.core.origin import require_our_origin
from app.modules.auth import public as auth
from app.use_cases import current_person, sign_up

# Every route is covered, so a new one cannot forget the check
api_router = APIRouter(dependencies=[Depends(require_our_origin)])
api_router.include_router(sign_up.router)
api_router.include_router(current_person.router)
api_router.include_router(auth.router)
api_router.include_router(utils.router)
