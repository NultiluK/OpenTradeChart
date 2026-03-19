from __future__ import annotations

import asyncio
import json
import logging
from typing import Any, Callable

import ccxt.async_support as ccxt

from backend.datasource.base import DataSource

logger = logging.getLogger(__name__)

PERIOD_TO_CCXT = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1h": "1h",
    "4h": "4h",
    "1d": "1d",
    "1w": "1w",
}


class BinanceDataSource(DataSource):
    name = "binance"
    max_limit = 1000

    def __init__(self) -> None:
        self._exchange: ccxt.binance | None = None
        self._subscriptions: dict[str, asyncio.Task] = {}

    def _get_exchange(self) -> ccxt.binance:
        if self._exchange is None:
            self._exchange = ccxt.binance({"enableRateLimit": True})
        return self._exchange

    async def search_symbols(self, keyword: str) -> list[dict]:
        exchange = self._get_exchange()
        await exchange.load_markets()
        results = []
        kw = keyword.upper()
        for sym, market in exchange.markets.items():
            if kw in sym.upper() or kw in market.get("id", "").upper():
                results.append(
                    {
                        "ticker": sym,
                        "name": sym,
                        "exchange": "Binance",
                        "market": market.get("type", "spot"),
                        "pricePrecision": market.get("precision", {}).get("price", 8),
                        "volumePrecision": market.get("precision", {}).get("amount", 8),
                    }
                )
                if len(results) >= 50:
                    break
        return results

    async def _fetch_kline_page(
        self,
        symbol: str,
        period: str,
        start: int,
        end: int,
        limit: int,
    ) -> list[dict]:
        exchange = self._get_exchange()
        tf = PERIOD_TO_CCXT.get(period, period)
        ohlcv = await exchange.fetch_ohlcv(
            symbol, timeframe=tf, since=start, limit=limit
        )
        result = []
        for candle in ohlcv:
            ts = int(candle[0])
            if ts > end:
                break
            result.append(
                {
                    "timestamp": ts,
                    "open": float(candle[1]),
                    "high": float(candle[2]),
                    "low": float(candle[3]),
                    "close": float(candle[4]),
                    "volume": float(candle[5]),
                    "turnover": 0.0,
                }
            )
        return result

    async def subscribe(
        self,
        symbol: str,
        period: str,
        callback: Callable[[dict], Any],
    ) -> None:
        key = f"{symbol}_{period}"
        if key in self._subscriptions:
            return

        async def _poll():
            exchange = self._get_exchange()
            tf = PERIOD_TO_CCXT.get(period, period)
            while True:
                try:
                    ohlcv = await exchange.fetch_ohlcv(symbol, timeframe=tf, limit=1)
                    if ohlcv:
                        candle = ohlcv[-1]
                        data = {
                            "timestamp": int(candle[0]),
                            "open": float(candle[1]),
                            "high": float(candle[2]),
                            "low": float(candle[3]),
                            "close": float(candle[4]),
                            "volume": float(candle[5]),
                            "turnover": 0.0,
                        }
                        await callback(data)
                except Exception:
                    logger.exception("Binance poll error for %s", key)
                await asyncio.sleep(3)

        self._subscriptions[key] = asyncio.create_task(_poll())

    async def unsubscribe(self, symbol: str, period: str) -> None:
        key = f"{symbol}_{period}"
        task = self._subscriptions.pop(key, None)
        if task:
            task.cancel()

    async def close(self) -> None:
        for task in self._subscriptions.values():
            task.cancel()
        self._subscriptions.clear()
        if self._exchange:
            await self._exchange.close()
            self._exchange = None
