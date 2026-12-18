"""In-memory signalling hub: one phone and one viewer per capture session.

It only passes WebRTC set-up messages between the two peers. Video never goes through here.
"""

from __future__ import annotations

import json
import logging
from typing import Protocol

logger = logging.getLogger("mappa.signalling")

PHONE = "phone"
VIEWER = "viewer"
ROLES = (PHONE, VIEWER)

# Messages the hub passes on, unchanged, to the other peer. Anything else is dropped.
FORWARDED_TYPES = frozenset({"offer", "answer", "candidate", "bye"})

# A reconnected viewer sends this to ask the phone to offer again. The phone is sent PEER_JOINED.
VIEWER_READY_TYPE = "viewer-ready"

# Messages the hub itself sends.
READY = {"type": "ready"}
PEER_JOINED = {"type": "peer-joined"}
PEER_LEFT = {"type": "peer-left"}
BYE = {"type": "bye"}

CLOSE_NORMAL = 1000
CLOSE_UNAUTHORISED = 4401
CLOSE_FORBIDDEN = 4403
CLOSE_NOT_FOUND = 4404
CLOSE_REPLACED = 4409


class PeerSocket(Protocol):
    async def send_json(self, data: object) -> None: ...
    async def send_text(self, data: str) -> None: ...
    async def close(self, code: int = ..., reason: str | None = ...) -> None: ...


def other_role(role: str) -> str:
    return VIEWER if role == PHONE else PHONE


def message_type(text: str) -> str | None:
    """The `type` of a JSON object message, or None if `text` is anything else."""
    try:
        message = json.loads(text)
    except ValueError:
        return None
    return message.get("type") if isinstance(message, dict) else None


def forwardable_text(text: str) -> bool:
    """True when `text` is a JSON object whose type the hub is allowed to pass on."""
    return message_type(text) in FORWARDED_TYPES


class SignalHub:
    def __init__(self) -> None:
        self._sessions: dict[str, dict[str, PeerSocket]] = {}

    def peer(self, session_id: str, role: str) -> PeerSocket | None:
        return self._sessions.get(session_id, {}).get(role)

    async def join(self, session_id: str, role: str, socket: PeerSocket) -> None:
        """Register `socket`, replacing any earlier socket of the same role."""
        peers = self._sessions.setdefault(session_id, {})
        previous = peers.get(role)
        peers[role] = socket
        if previous is not None:
            await self._close_quietly(previous, CLOSE_REPLACED)
        await self._send_quietly(socket, READY)
        phone = peers.get(PHONE)
        if phone is not None and peers.get(VIEWER) is not None:
            # Whoever arrived second, the phone must (re)start the offer.
            await self._send_quietly(phone, PEER_JOINED)

    async def leave(self, session_id: str, role: str, socket: PeerSocket) -> None:
        """Forget `socket` if it is still the current one, and tell the other peer."""
        peers = self._sessions.get(session_id)
        if peers is None or peers.get(role) is not socket:
            return
        del peers[role]
        remaining = peers.get(other_role(role))
        if not peers:
            del self._sessions[session_id]
        if remaining is not None:
            await self._send_quietly(remaining, PEER_LEFT)

    async def forward(self, session_id: str, sender_role: str, text: str) -> None:
        """Pass an allowed message to the other peer of the same session, unchanged."""
        if sender_role == VIEWER and message_type(text) == VIEWER_READY_TYPE:
            phone = self.peer(session_id, PHONE)
            if phone is not None:
                await self._send_quietly(phone, PEER_JOINED)
            return
        if not forwardable_text(text):
            return
        target = self.peer(session_id, other_role(sender_role))
        if target is None:
            return
        try:
            await target.send_text(text)
        except Exception:  # the peer is gone; its own handler will clean up
            logger.info("Could not forward to %s of session %s", other_role(sender_role), session_id)

    async def close_session(self, session_id: str) -> None:
        """Tell both peers goodbye and close their sockets."""
        peers = self._sessions.pop(session_id, {})
        for socket in peers.values():
            await self._send_quietly(socket, BYE)
            await self._close_quietly(socket, CLOSE_NORMAL)

    @staticmethod
    async def _send_quietly(socket: PeerSocket, message: dict) -> None:
        try:
            await socket.send_json(message)
        except Exception:  # a closed socket is not an error here
            logger.info("Signalling send failed", exc_info=True)

    @staticmethod
    async def _close_quietly(socket: PeerSocket, code: int) -> None:
        try:
            await socket.close(code=code)
        except Exception:
            logger.info("Signalling close failed", exc_info=True)
