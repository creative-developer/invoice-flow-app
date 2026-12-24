from datetime import timedelta
from pathlib import Path

from app.core.config import settings
from app.core.email import EmailData, render_email_template
from app.modules.auth.links import LINK_LIFETIMES
from app.modules.auth.models import LinkKind

TEMPLATES = Path(__file__).parent / "email_templates"


def generate_confirm_email_email(*, email_to: str, token: str) -> EmailData:
    # Anyone can type someone else's address at sign-up, so the message repeats
    # nothing that the person signing up has typed
    return _generate_link_email(
        email_to=email_to,
        token=token,
        kind=LinkKind.CONFIRM_EMAIL,
        page="confirm-email",
        template="confirm_email.html",
        subject="Confirm your email",
    )


def generate_reset_password_email(*, email_to: str, token: str) -> EmailData:
    return _generate_link_email(
        email_to=email_to,
        token=token,
        kind=LinkKind.RESET_PASSWORD,
        page="reset-password",
        template="reset_password.html",
        subject="Reset your password",
    )


def _generate_link_email(
    *,
    email_to: str,
    token: str,
    kind: LinkKind,
    page: str,
    template: str,
    subject: str,
) -> EmailData:
    html_content = render_email_template(
        template=TEMPLATES / template,
        context={
            "project_name": settings.PROJECT_NAME,
            "valid_hours": LINK_LIFETIMES[kind] // timedelta(hours=1),
            "link": f"{settings.FRONTEND_HOST}/{page}?token={token}",
        },
    )
    return EmailData(
        email_to=email_to,
        subject=f"{settings.PROJECT_NAME} - {subject}",
        html_content=html_content,
    )
