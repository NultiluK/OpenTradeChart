from __future__ import annotations

import asyncio
import json
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["websocket"])
logger = logging.getLogger(__name__)


class ConnectionManager:
    def __init__(self) -> None:
        self._connections: dict[str, set[WebSocket]] = {}

    async def connect(self, ws: WebSocket, key: str) -> None:
        await ws.accept()
        self._connections.setdefault(key, set()).add(ws)

    def disconnect(self, ws: WebSocket, key: str) -> None:
        conns = self._connections.get(key)
        if conns:
            conns.discard(ws)
            if not conns:
                del self._connections[key]

    async def broadcast(self, key: str, data: dict) -> None:
        conns = self._connections.get(key, set()).copy()
        msg = json.dumps(data)
        for ws in conns:
            try:
                await ws.send_text(msg)
            except Exception:
                self._connections.get(key, set()).discard(ws)

    def has_subscribers(self, key: str) -> bool:
        return bool(self._connections.get(key))


manager = ConnectionManager()


@router.websocket("/ws/kline/{symbol}/{period}")
async def kline_ws(ws: WebSocket, symbol: str, period: str):
    key = f"{symbol}_{period}"
    await manager.connect(ws, key)

    from backend.main import app_state

    ds = app_state.registry.get_default()

    async def on_data(data: dict) -> None:
        await manager.broadcast(key, data)

    try:
        await ds.subscribe(symbol, period, on_data)

        while True:
            try:
                msg = await asyncio.wait_for(ws.receive_text(), timeout=30)
                if msg == "ping":
                    await ws.send_text("pong")
            except asyncio.TimeoutError:
                await ws.send_text("pong")
            except WebSocketDisconnect:
                break
    finally:
        manager.disconnect(ws, key)
        if not manager.has_subscribers(key):
            await ds.unsubscribe(symbol, period)
