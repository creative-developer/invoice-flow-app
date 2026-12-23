from pathlib import Path

from app.core.config import settings
from app.core.email import EmailData, render_email_template
from app.modules.auth.links import LINK_LIFETIMES
from app.modules.auth.models import LinkKind

TEMPLATES = Path(__file__).parent / "email_templates"


def generate_confirm_email_email(*, email_to: str, token: str) -> EmailData:
    # Anyone can type someone else's address at sign-up, so the message repeats
    # nothing that the person signing up has typed
    html_content = render_email_template(
        template=TEMPLATES / "confirm_email.html",
        context={
            "project_name": settings.PROJECT_NAME,
            "valid_hours": int(
                LINK_LIFETIMES[LinkKind.CONFIRM_EMAIL].total_seconds() // 3600
            ),
            "link": f"{settings.FRONTEND_HOST}/confirm-email?token={token}",
        },
    )
    return EmailData(
        email_to=email_to,
        subject=f"{settings.PROJECT_NAME} - Confirm your email",
        html_content=html_content,
    )


def generate_reset_password_email(email_to: str, email: str, token: str) -> EmailData:
    project_name = settings.PROJECT_NAME
    subject = f"{project_name} - Password recovery for user {email}"
    link = f"{settings.FRONTEND_HOST}/reset-password?token={token}"
    html_content = render_email_template(
        template=TEMPLATES / "reset_password.html",
        context={
            "project_name": settings.PROJECT_NAME,
            "username": email,
            "email": email_to,
            "valid_hours": settings.EMAIL_RESET_TOKEN_EXPIRE_HOURS,
            "link": link,
        },
    )
    return EmailData(email_to=email_to, html_content=html_content, subject=subject)
