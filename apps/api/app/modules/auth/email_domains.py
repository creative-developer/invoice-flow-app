"""Which email domains a new person may not use."""

from disposable_email_domains import blocklist
from email_validator import validate_email
from fastapi import status

from app.core.errors import ErrorCode, SavedRefusal

# Accepted with their subdomains even if the package lists them. Add a domain here
# when it was listed by mistake.
EXCEPTIONS = frozenset(
    {
        # Forwarding services: their addresses reach a real person
        "duck.com",  # DuckDuckGo
        "icloud.com",  # Apple Hide My Email
        "mozmail.com",  # Firefox Relay
        "privaterelay.appleid.com",  # Apple Hide My Email
    }
)


class DisposableEmail(SavedRefusal):
    # Saved, because the attempt to sign up counts
    status_code = status.HTTP_422_UNPROCESSABLE_CONTENT
    code = ErrorCode.DISPOSABLE_EMAIL
    message = "Temporary email addresses are not accepted"


def check_email_domain(email: str) -> None:
    """Refuse a temporary address. The list is in the package: nothing is sent out."""
    # The list spells domains in other alphabets in ASCII ("xn--...")
    domain = validate_email(email, check_deliverability=False).ascii_domain
    labels = domain.split(".")
    # The list names a service once, so its subdomains are found by their parents
    domains = {".".join(labels[i:]) for i in range(len(labels))}
    if domains & blocklist and not domains & EXCEPTIONS:
        raise DisposableEmail
