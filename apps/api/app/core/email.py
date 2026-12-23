import logging
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import emails
from jinja2 import Template

from app.core.config import settings

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class EmailData:
    email_to: str
    html_content: str
    subject: str


def render_email_template(*, template: Path, context: dict[str, Any]) -> str:
    html_content: str = Template(template.read_text()).render(context)
    return html_content


def send_email(email: EmailData) -> None:
    """Send after the commit, usually as a background task.

    A failure is only logged: what the person did is already saved.
    """
    try:
        _send_over_smtp(email)
    except Exception:
        logger.exception("Could not send an email")


def _send_over_smtp(email: EmailData) -> None:
    assert settings.emails_enabled, "no provided configuration for email variables"
    assert settings.EMAILS_FROM_EMAIL  # For type checker
    message = emails.message.Message(
        subject=email.subject,
        html=email.html_content,
        mail_from=(settings.EMAILS_FROM_NAME, settings.EMAILS_FROM_EMAIL),
    )
    smtp_options = {
        "host": settings.SMTP_HOST,
        "port": settings.SMTP_PORT,
        # Otherwise a failure is returned instead of raised
        "fail_silently": False,
    }
    if settings.SMTP_TLS:
        smtp_options["tls"] = True
    elif settings.SMTP_SSL:
        smtp_options["ssl"] = True
    if settings.SMTP_USER:
        smtp_options["user"] = settings.SMTP_USER
    if settings.SMTP_PASSWORD:
        smtp_options["password"] = settings.SMTP_PASSWORD
    response = message.send(to=email.email_to, smtp=smtp_options)
    logger.info(f"send email result: {response}")
