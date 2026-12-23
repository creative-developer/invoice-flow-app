"""The address a request came from, for limits on one IP.

See docs/research/client-ip-behind-proxy.md.
"""

from ipaddress import IPv6Address, IPv6Network, ip_address
from typing import Annotated

from fastapi import Depends, Request

from app.core.config import settings


def _to_counted_address(value: str) -> str | None:
    """The part of the address to count by, or None if it is not one IP address."""
    try:
        ip = ip_address(value.strip())
    except ValueError:
        return None
    if not isinstance(ip, IPv6Address):
        return str(ip)
    if ip.ipv4_mapped:
        return str(ip.ipv4_mapped)
    # One customer usually holds a whole /64, so full addresses are easy to change
    return str(IPv6Network((int(ip), 64), strict=False))


def get_client_ip(request: Request) -> str:
    """
    An IPv4 address or an IPv6 /64 prefix.

    It is the connection's address, which uvicorn has already replaced if the
    connection came from a proxy listed in FORWARDED_ALLOW_IPS, unless the
    deployment names the header in which its host writes the client's address.
    """
    if settings.CLIENT_IP_HEADER:
        # Joined, so that a header sent twice is not one address and is ignored
        value = ",".join(request.headers.getlist(settings.CLIENT_IP_HEADER))
        if address := _to_counted_address(value):
            return address
    connection = request.client.host if request.client else ""
    # Anything that is not an address shares one count, so varying it gains nothing
    return _to_counted_address(connection) or "unknown"


ClientIp = Annotated[str, Depends(get_client_ip)]
