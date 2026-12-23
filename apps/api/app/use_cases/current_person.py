"""Reading the current person joins `auth` and `workspaces`."""

import uuid

from fastapi import APIRouter
from pydantic import BaseModel, ConfigDict
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.db import SessionDep
from app.core.errors import NotSignedIn, describe_refusals
from app.modules.auth import public as auth
from app.modules.workspaces import public as workspaces

router = APIRouter(tags=["current person"])


class CurrentPersonWorkspace(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    role: workspaces.Role


class CurrentPerson(BaseModel):
    id: uuid.UUID
    name: str
    email: str
    email_confirmed: bool
    workspaces: list[CurrentPersonWorkspace]


async def get_current_person(
    session: AsyncSession, person_id: uuid.UUID
) -> CurrentPerson:
    person = await auth.get_person(session, person_id)
    if not person:
        raise NotSignedIn
    return CurrentPerson(
        id=person.id,
        name=person.name,
        email=person.email,
        email_confirmed=person.email_confirmed,
        workspaces=[
            CurrentPersonWorkspace.model_validate(workspace)
            for workspace in await workspaces.list_person_workspaces(
                session, person_id=person_id
            )
        ],
    )


@router.get("/me", responses=describe_refusals(NotSignedIn))
async def read_current_person(
    session: SessionDep, person_id: auth.SignedInPersonId
) -> CurrentPerson:
    """
    The signed-in person and the workspaces they belong to.
    """
    return await get_current_person(session, person_id)
