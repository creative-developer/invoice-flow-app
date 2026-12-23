"""What the module does with workspaces and memberships. The caller commits."""

import uuid
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.modules.workspaces.models import Membership, Role, Workspace


@dataclass(frozen=True)
class PersonWorkspace:
    """A workspace as seen by one of the people in it."""

    id: uuid.UUID
    name: str
    role: Role


async def create_first_workspace(
    session: AsyncSession, *, owner_id: uuid.UUID, owner_name: str, now: datetime
) -> None:
    workspace = Workspace(name=f"{owner_name}'s workspace", created_at=now)
    session.add(workspace)
    await session.flush()
    session.add(
        Membership(
            person_id=owner_id,
            workspace_id=workspace.id,
            role=Role.OWNER,
            created_at=now,
        )
    )
    await session.flush()


async def list_person_workspaces(
    session: AsyncSession, *, person_id: uuid.UUID
) -> list[PersonWorkspace]:
    rows = await session.execute(
        select(Workspace.id, Workspace.name, Membership.role)
        .join(Membership, Membership.workspace_id == Workspace.id)
        .where(Membership.person_id == person_id)
        .order_by(Membership.created_at, Workspace.id)
    )
    return [PersonWorkspace(id=id, name=name, role=role) for id, name, role in rows]
