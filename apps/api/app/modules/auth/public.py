"""The only file of this module that other code may import (ADR 0001, rule 1)."""

from app.modules.auth.routes import router

__all__ = ["router"]
