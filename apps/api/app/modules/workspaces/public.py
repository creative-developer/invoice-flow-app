"""The only file of this module that other code may import (ADR 0001, rule 1)."""

from app.modules.workspaces.models import Role
from app.modules.workspaces.service import (
    create_first_workspace,
    list_person_workspaces,
)

__all__ = ["Role", "create_first_workspace", "list_person_workspaces"]
