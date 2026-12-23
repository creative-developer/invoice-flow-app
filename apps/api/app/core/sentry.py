import sentry_sdk
from sentry_sdk.transport import Transport


def init_sentry(dsn: str, transport: type[Transport] | None = None) -> None:
    sentry_sdk.init(
        dsn=dsn,
        transport=transport,
        traces_sample_rate=1.0,
        # Request bodies and local variables hold passwords. Sentry's own filter
        # only knows exact names such as "password", not "new_password".
        max_request_body_size="never",
        include_local_variables=False,
    )
