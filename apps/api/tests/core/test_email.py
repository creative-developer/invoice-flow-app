import socket
import ssl
import subprocess
from collections.abc import Generator
from pathlib import Path
from threading import Thread

import pytest
from emails.message import Message as OutgoingEmail

from app.core.config import settings
from app.core.email import EmailData, _send_over_smtp

# Taken before the `outbox` fixture replaces it
real_send = OutgoingEmail.send

EMAIL = EmailData(email_to="anna@example.com", html_content="link", subject="Hello")


class MailServer:
    """Accepts one message over TLS, with a certificate that nobody has signed."""

    def __init__(self, folder: Path, *, starttls: bool) -> None:
        self.received = b""
        self.certificate = folder / "cert.pem"
        key = folder / "key.pem"
        subprocess.run(
            ["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes"]
            + ["-keyout", str(key), "-out", str(self.certificate), "-days", "1"]
            + ["-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"],
            check=True,
            capture_output=True,
        )
        self._context = ssl.create_default_context(ssl.Purpose.CLIENT_AUTH)
        self._context.load_cert_chain(self.certificate, key)
        self._starttls = starttls
        self._listener = socket.create_server(("localhost", 0))
        self.port = self._listener.getsockname()[1]
        self._thread = Thread(target=self._serve, daemon=True)
        self._thread.start()

    def _serve(self) -> None:
        while True:
            try:
                connection, _ = self._listener.accept()
            except OSError:
                return
            # `emails` opens two connections for SMTP_SSL and leaves the first one idle
            Thread(target=self._answer, args=[connection], daemon=True).start()

    def _answer(self, connection: socket.socket) -> None:
        connection.settimeout(5)
        try:
            if not self._starttls:
                connection = self._context.wrap_socket(connection, server_side=True)
            self._talk(connection)
        except OSError:
            pass  # The client refused the certificate and left
        finally:
            connection.close()

    def _talk(self, connection: socket.socket) -> None:
        connection.sendall(b"220 ready\r\n")
        in_message = False
        while data := connection.recv(65536):
            self.received += data
            if in_message:
                if self.received.endswith(b"\r\n.\r\n"):
                    in_message = False
                    connection.sendall(b"250 ok\r\n")
            elif data.upper().startswith(b"EHLO"):
                connection.sendall(b"250-localhost\r\n250 STARTTLS\r\n")
            elif data.upper().startswith(b"STARTTLS"):
                connection.sendall(b"220 go\r\n")
                connection = self._context.wrap_socket(connection, server_side=True)
            elif data.upper().startswith(b"DATA"):
                in_message = True
                connection.sendall(b"354 go\r\n")
            else:
                connection.sendall(b"250 ok\r\n")

    def close(self) -> None:
        self._listener.close()


@pytest.fixture(params=["starttls", "ssl"])
def mail_server(
    request: pytest.FixtureRequest, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Generator[MailServer]:
    starttls = request.param == "starttls"
    server = MailServer(tmp_path, starttls=starttls)
    monkeypatch.setattr(OutgoingEmail, "send", real_send)
    monkeypatch.setattr(settings, "SMTP_HOST", "localhost")
    monkeypatch.setattr(settings, "SMTP_PORT", server.port)
    monkeypatch.setattr(settings, "SMTP_TLS", starttls)
    monkeypatch.setattr(settings, "SMTP_SSL", not starttls)
    monkeypatch.setattr(settings, "EMAILS_FROM_EMAIL", "info@example.com")
    yield server
    server.close()


async def test_message_goes_to_a_mail_server_with_a_trusted_certificate(
    mail_server: MailServer, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("SSL_CERT_FILE", str(mail_server.certificate))

    _send_over_smtp(EMAIL)

    assert b"Subject: Hello" in mail_server.received


async def test_nothing_is_sent_to_a_mail_server_with_an_untrusted_certificate(
    mail_server: MailServer,
) -> None:
    with pytest.raises(ssl.SSLCertVerificationError):
        _send_over_smtp(EMAIL)

    assert b"MAIL" not in mail_server.received.upper()
    assert b"Subject: Hello" not in mail_server.received
