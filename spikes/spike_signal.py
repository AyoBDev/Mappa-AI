"""Block A2 spike: tiny WebSocket signalling relay for the WebRTC test.

Throwaway. Not imported by src/ or server/app/.
Run: server/.venv/bin/python spikes/spike_signal.py
Listens on 127.0.0.1:8765. Vite proxies wss://<host>:5173/spike-ws to it.

Clients connect to /?role=phone or /?role=laptop. Every message is forwarded to
the other role. Messages from one role are kept so a late joiner receives them.
"""

import asyncio
import json
from urllib.parse import parse_qs, urlparse

from websockets.asyncio.server import serve

HOST = "127.0.0.1"
PORT = 8765

peers: dict[str, object] = {}
history: dict[str, list[str]] = {"phone": [], "laptop": []}


def other(role: str) -> str:
    return "laptop" if role == "phone" else "phone"


async def handler(websocket) -> None:
    query = parse_qs(urlparse(websocket.request.path).query)
    role = query.get("role", [""])[0]
    if role not in history:
        await websocket.close(code=4000, reason="role must be phone or laptop")
        return
    history[role] = []  # a reconnecting role starts a fresh negotiation
    peers[role] = websocket
    print(f"[signal] {role} connected", flush=True)
    for stored in history[other(role)]:
        await websocket.send(stored)
    try:
        async for message in websocket:
            history[role].append(message)
            kind = json.loads(message).get("type")
            print(f"[signal] {role} -> {other(role)}: {kind}", flush=True)
            target = peers.get(other(role))
            if target is not None:
                try:
                    await target.send(message)
                except Exception:
                    pass
    finally:
        if peers.get(role) is websocket:
            del peers[role]
        print(f"[signal] {role} disconnected", flush=True)


async def main() -> None:
    async with serve(handler, HOST, PORT):
        print(f"[signal] listening on ws://{HOST}:{PORT}", flush=True)
        await asyncio.Future()


if __name__ == "__main__":
    asyncio.run(main())
