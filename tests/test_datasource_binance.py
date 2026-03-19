from __future__ import annotations

import asyncio
import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from backend.datasource.binance_ds import BinanceDataSource


@pytest.fixture
def binance_ds():
    return BinanceDataSource()


@pytest.fixture
def mock_exchange():
    exchange = MagicMock()
    exchange.markets = {
        "BTC/USDT": {"id": "BTCUSDT", "type": "spot", "precision": {"price": 2, "amount": 6}},
        "ETH/USDT": {"id": "ETHUSDT", "type": "spot", "precision": {"price": 2, "amount": 4}},
        "BNB/USDT": {"id": "BNBUSDT", "type": "spot", "precision": {"price": 4, "amount": 2}},
    }
    exchange.load_markets = AsyncMock()
    exchange.fetch_ohlcv = AsyncMock(return_value=[])
    exchange.close = AsyncMock()
    return exchange


async def test_search_symbols(binance_ds, mock_exchange):
    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        results = await binance_ds.search_symbols("BTC")

    assert len(results) == 1
    assert results[0]["ticker"] == "BTC/USDT"
    assert results[0]["exchange"] == "Binance"


async def test_search_symbols_case_insensitive(binance_ds, mock_exchange):
    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        results = await binance_ds.search_symbols("btc")

    assert len(results) == 1
    assert results[0]["ticker"] == "BTC/USDT"


async def test_search_symbols_multiple_matches(binance_ds, mock_exchange):
    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        results = await binance_ds.search_symbols("USDT")

    assert len(results) == 3


async def test_search_symbols_no_match(binance_ds, mock_exchange):
    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        results = await binance_ds.search_symbols("DOGE")

    assert len(results) == 0


async def test_fetch_kline_page(binance_ds, mock_exchange):
    mock_exchange.fetch_ohlcv = AsyncMock(return_value=[
        [1000, 100.0, 110.0, 90.0, 105.0, 1000.0],
        [2000, 105.0, 115.0, 95.0, 110.0, 1200.0],
    ])

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        result = await binance_ds._fetch_kline_page("BTC/USDT", "1d", 1000, 3000, 100)

    assert len(result) == 2
    assert result[0]["timestamp"] == 1000
    assert result[0]["open"] == 100.0
    assert result[0]["close"] == 105.0
    assert result[1]["timestamp"] == 2000


async def test_fetch_kline_page_filters_beyond_end(binance_ds, mock_exchange):
    mock_exchange.fetch_ohlcv = AsyncMock(return_value=[
        [1000, 100.0, 110.0, 90.0, 105.0, 1000.0],
        [5000, 105.0, 115.0, 95.0, 110.0, 1200.0],
    ])

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        result = await binance_ds._fetch_kline_page("BTC/USDT", "1d", 1000, 3000, 100)

    assert len(result) == 1
    assert result[0]["timestamp"] == 1000


async def test_fetch_kline_page_empty(binance_ds, mock_exchange):
    mock_exchange.fetch_ohlcv = AsyncMock(return_value=[])

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        result = await binance_ds._fetch_kline_page("BTC/USDT", "1d", 1000, 3000, 100)

    assert result == []


async def test_subscribe_creates_task(binance_ds, mock_exchange):
    callback = AsyncMock()
    mock_exchange.fetch_ohlcv = AsyncMock(return_value=[
        [1000, 100.0, 110.0, 90.0, 105.0, 1000.0]
    ])

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        await binance_ds.subscribe("BTC/USDT", "1d", callback)

    assert "BTC/USDT_1d" in binance_ds._subscriptions
    await binance_ds.unsubscribe("BTC/USDT", "1d")


async def test_subscribe_idempotent(binance_ds, mock_exchange):
    callback1 = AsyncMock()
    callback2 = AsyncMock()

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        await binance_ds.subscribe("BTC/USDT", "1d", callback1)
        task1 = binance_ds._subscriptions.get("BTC/USDT_1d")
        await binance_ds.subscribe("BTC/USDT", "1d", callback2)
        task2 = binance_ds._subscriptions.get("BTC/USDT_1d")

    assert task1 is task2
    await binance_ds.unsubscribe("BTC/USDT", "1d")


async def test_unsubscribe_removes_task(binance_ds, mock_exchange):
    callback = AsyncMock()

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        await binance_ds.subscribe("BTC/USDT", "1d", callback)
        assert "BTC/USDT_1d" in binance_ds._subscriptions

        await binance_ds.unsubscribe("BTC/USDT", "1d")
        assert "BTC/USDT_1d" not in binance_ds._subscriptions


async def test_unsubscribe_nonexistent(binance_ds):
    await binance_ds.unsubscribe("BTC/USDT", "1d")


async def test_close(binance_ds, mock_exchange):
    binance_ds._exchange = mock_exchange
    callback = AsyncMock()

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        await binance_ds.subscribe("BTC/USDT", "1d", callback)

    await binance_ds.close()
    assert len(binance_ds._subscriptions) == 0
    mock_exchange.close.assert_awaited_once()


async def test_get_kline_paginated(binance_ds, mock_exchange):
    """Test the base class get_kline pagination through BinanceDataSource."""
    page1 = [[i * 1000, 100.0, 110.0, 90.0, 105.0, 1000.0] for i in range(1000)]
    page2 = [[1000000 + i * 1000, 100.0, 110.0, 90.0, 105.0, 1000.0] for i in range(5)]

    mock_exchange.fetch_ohlcv = AsyncMock(side_effect=[page1, page2])

    with patch.object(binance_ds, "_get_exchange", return_value=mock_exchange):
        result = await binance_ds.get_kline("BTC/USDT", "1d", 0, 2000000)

    assert len(result) == 1005
    assert mock_exchange.fetch_ohlcv.call_count == 2


def test_name():
    ds = BinanceDataSource()
    assert ds.name == "binance"
    assert ds.max_limit == 1000
