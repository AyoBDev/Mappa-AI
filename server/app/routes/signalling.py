"""WS /api/signal/{id}?role=phone|viewer: WebRTC signalling.

The phone is LAN-reachable and proves itself with its phone secret in the first message.
The viewer is the reviewer on the laptop and is checked the same way as every reviewer route.
"""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, WebSocket
from starlette.websockets import WebSocketDisconnect

from app import session_store
from app.config import Settings
from app.db import get_connection
from app.security import is_loopback, original_client_ip
from app.signalling import (
    CLOSE_FORBIDDEN,
    CLOSE_NOT_FOUND,
    CLOSE_UNAUTHORISED,
    ROLES,
    VIEWER,
    SignalHub,
)

router = APIRouter()

AUTH_TIMEOUT_S = 10
POLICY_VIOLATION = 1008


async def receive_text(socket: WebSocket) -> str | None:
    """The next text frame; None for a binary frame. Raises WebSocketDisconnect when closed."""
    message = await socket.receive()
    if message["type"] == "websocket.disconnect":
        raise WebSocketDisconnect(message.get("code", 1000))
    return message.get("text")


def session_is_paired(settings: Settings, session_id: str) -> bool:
    connection = get_connection(settings.db_path)
    try:
        row = session_store.get_session_row(connection, session_id)
        return row is not None and row["status"] == "paired"
    finally:
        connection.close()


def phone_secret_is_valid(settings: Settings, session_id: str, phone_secret: str | None) -> bool:
    connection = get_connection(settings.db_path)
    try:
        return session_store.phone_secret_is_valid(connection, session_id, phone_secret)
    finally:
        connection.close()


async def read_phone_secret(socket: WebSocket) -> str | None:
    """The secret from the phone's first message, or None if it is not a valid auth message."""
    try:
        text = await asyncio.wait_for(receive_text(socket), timeout=AUTH_TIMEOUT_S)
        message = json.loads(text or "")
    except (TimeoutError, ValueError, WebSocketDisconnect):
        return None
    if not isinstance(message, dict) or message.get("type") != "auth":
        return None
    secret = message.get("phoneSecret")
    return secret if isinstance(secret, str) else None


async def admit(socket: WebSocket, role: str, session_id: str, settings: Settings) -> bool:
    """Accept the socket, then check who it is. Closes it with a reason code when refused."""
    await socket.accept()
    if role == VIEWER:
        if not is_loopback(original_client_ip(socket)):
            await socket.close(code=CLOSE_FORBIDDEN)
            return False
        if not session_is_paired(settings, session_id):
            await socket.close(code=CLOSE_NOT_FOUND)
            return False
        return True
    secret = await read_phone_secret(socket)
    if not phone_secret_is_valid(settings, session_id, secret):
        await socket.close(code=CLOSE_UNAUTHORISED)
        return False
    return True


@router.websocket("/api/signal/{session_id}")
async def signal(socket: WebSocket, session_id: str, role: str = "") -> None:
    if role not in ROLES:
        await socket.close(code=POLICY_VIOLATION)
        return
    hub: SignalHub = socket.app.state.signal_hub
    if not await admit(socket, role, session_id, socket.app.state.settings):
        return
    await hub.join(session_id, role, socket)
    try:
        while True:
            text = await receive_text(socket)
            if text is not None:
                await hub.forward(session_id, role, text)
    except WebSocketDisconnect:
        pass
    finally:
        await hub.leave(session_id, role, socket)

