from __future__ import annotations

import pytest
from unittest.mock import AsyncMock, patch

from backend.api.websocket import ConnectionManager


@pytest.fixture
def manager():
    return ConnectionManager()


def test_manager_initial_empty(manager):
    assert not manager.has_subscribers("any_key")


async def test_connect_and_has_subscribers(manager):
    ws = AsyncMock()
    await manager.connect(ws, "BTC_1d")

    ws.accept.assert_awaited_once()
    assert manager.has_subscribers("BTC_1d")


async def test_disconnect(manager):
    ws = AsyncMock()
    await manager.connect(ws, "BTC_1d")
    assert manager.has_subscribers("BTC_1d")

    manager.disconnect(ws, "BTC_1d")
    assert not manager.has_subscribers("BTC_1d")


async def test_disconnect_one_of_multiple(manager):
    ws1 = AsyncMock()
    ws2 = AsyncMock()
    await manager.connect(ws1, "BTC_1d")
    await manager.connect(ws2, "BTC_1d")
    assert manager.has_subscribers("BTC_1d")

    manager.disconnect(ws1, "BTC_1d")
    assert manager.has_subscribers("BTC_1d")

    manager.disconnect(ws2, "BTC_1d")
    assert not manager.has_subscribers("BTC_1d")


async def test_broadcast(manager):
    ws1 = AsyncMock()
    ws2 = AsyncMock()
    await manager.connect(ws1, "BTC_1d")
    await manager.connect(ws2, "BTC_1d")

    await manager.broadcast("BTC_1d", {"timestamp": 1000, "close": 100.0})

    ws1.send_text.assert_awaited_once()
    ws2.send_text.assert_awaited_once()
    sent = ws1.send_text.call_args[0][0]
    assert '"timestamp"' in sent
    assert '"close"' in sent


async def test_broadcast_no_subscribers(manager):
    await manager.broadcast("EMPTY_KEY", {"data": 1})


async def test_broadcast_removes_failed_ws(manager):
    ws_good = AsyncMock()
    ws_bad = AsyncMock()
    ws_bad.send_text = AsyncMock(side_effect=Exception("connection lost"))

    await manager.connect(ws_good, "BTC_1d")
    await manager.connect(ws_bad, "BTC_1d")

    await manager.broadcast("BTC_1d", {"data": 1})

    ws_good.send_text.assert_awaited_once()
    conns = manager._connections.get("BTC_1d", set())
    assert ws_bad not in conns


async def test_disconnect_nonexistent_key(manager):
    ws = AsyncMock()
    manager.disconnect(ws, "nonexistent_key")


async def test_multiple_keys_isolated(manager):
    ws1 = AsyncMock()
    ws2 = AsyncMock()
    await manager.connect(ws1, "BTC_1d")
    await manager.connect(ws2, "ETH_1h")

    assert manager.has_subscribers("BTC_1d")
    assert manager.has_subscribers("ETH_1h")

    manager.disconnect(ws1, "BTC_1d")
    assert not manager.has_subscribers("BTC_1d")
    assert manager.has_subscribers("ETH_1h")
