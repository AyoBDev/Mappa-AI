"""Hashing, token generation and the reviewer guard.

This is hackathon-grade access control, not real authentication: reviewer routes are
limited to requests that originate on the laptop itself.
"""

from __future__ import annotations

import hashlib
import ipaddress
import secrets
import threading
from collections import deque

from fastapi import HTTPException, Request
from starlette.requests import HTTPConnection

TOKEN_BYTES = 24
PAIRING_CODE_DIGITS = 6
PAIRING_CODE_SPACE = 10**PAIRING_CODE_DIGITS
RECENT_CODE_MEMORY = 50_000
FORWARDED_FOR_HEADER = "x-forwarded-for"

_recent_codes: deque[str] = deque()
_recent_code_set: set[str] = set()
_code_lock = threading.Lock()


def hash_secret(secret: str) -> str:
    return hashlib.sha256(secret.encode("utf-8")).hexdigest()


def new_token() -> str:
    return secrets.token_urlsafe(TOKEN_BYTES)


def new_pairing_code() -> str:
    """A six-digit code that is not one of the most recently issued codes."""
    with _code_lock:
        while True:
            code = f"{secrets.randbelow(PAIRING_CODE_SPACE):0{PAIRING_CODE_DIGITS}d}"
            if code not in _recent_code_set:
                break
        _recent_codes.append(code)
        _recent_code_set.add(code)
        if len(_recent_codes) > RECENT_CODE_MEMORY:
            _recent_code_set.discard(_recent_codes.popleft())
        return code


def original_client_ip(request: HTTPConnection) -> str:
    """The right-most X-Forwarded-For value (added by our own proxy), else the socket peer.

    Left-most values are client-supplied and can be spoofed, so they are never trusted.
    """
    forwarded = request.headers.get(FORWARDED_FOR_HEADER)
    if forwarded:
        return forwarded.split(",")[-1].strip()
    return request.client.host if request.client else ""


def is_loopback(address: str) -> bool:
    try:
        return ipaddress.ip_address(address).is_loopback
    except ValueError:
        return False


def require_reviewer(request: Request) -> None:
    if not is_loopback(original_client_ip(request)):
        raise HTTPException(
            status_code=403,
            detail={"code": "forbidden", "message": "Reviewer routes are available on the laptop only."},
        )
