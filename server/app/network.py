"""LAN address and certificate checks for /api/health."""

from __future__ import annotations

import re
import socket
import subprocess
from pathlib import Path

OPENSSL_TIMEOUT_S = 5
# A documentation address (RFC 5737). Connecting a UDP socket to it sends no packets; it only
# makes the OS pick the outgoing interface, whose address is the LAN IP.
ROUTE_PROBE_ADDRESS = ("192.0.2.1", 9)
IP_ADDRESS_PATTERN = re.compile(r"IP Address:([0-9a-fA-F:.]+)")


def detect_lan_ip() -> str | None:
    """The laptop's LAN IPv4 address, or None when it is not on a network."""
    probe = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        probe.connect(ROUTE_PROBE_ADDRESS)
        address = probe.getsockname()[0]
    except OSError:
        return None
    finally:
        probe.close()
    return None if address.startswith("127.") or address == "0.0.0.0" else address


def cert_text_covers_ip(cert_text: str, ip: str | None) -> bool:
    """True when `openssl x509 -text` output lists exactly this IP as an alternative name."""
    if not ip:
        return False
    return ip in IP_ADDRESS_PATTERN.findall(cert_text)


def certificate_covers_ip(cert_path: Path, ip: str | None) -> bool:
    if not ip or not cert_path.is_file():
        return False
    try:
        result = subprocess.run(
            ["openssl", "x509", "-noout", "-text", "-in", str(cert_path)],
            capture_output=True,
            text=True,
            timeout=OPENSSL_TIMEOUT_S,
            check=True,
        )
    except (OSError, subprocess.SubprocessError):
        return False
    return cert_text_covers_ip(result.stdout, ip)
