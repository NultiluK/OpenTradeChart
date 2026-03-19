from __future__ import annotations

import asyncio
import logging
from datetime import datetime, timezone
from typing import Any, Callable

from backend.datasource.base import DataSource

logger = logging.getLogger(__name__)


def _ts_to_date(ts_ms: int) -> str:
    return datetime.fromtimestamp(ts_ms / 1000, tz=timezone.utc).strftime("%Y%m%d")


def _date_to_ts(date_str: str) -> int:
    dt = datetime.strptime(date_str, "%Y%m%d").replace(tzinfo=timezone.utc)
    return int(dt.timestamp() * 1000)


class AKShareDataSource(DataSource):
    name = "akshare"
    max_limit = 10000

    def __init__(self) -> None:
        self._subscriptions: dict[str, asyncio.Task] = {}

    async def search_symbols(self, keyword: str) -> list[dict]:
        import akshare as ak

        loop = asyncio.get_event_loop()
        try:
            df = await loop.run_in_executor(None, ak.stock_zh_a_spot_em)
        except Exception:
            logger.exception("AKShare search failed")
            return []

        kw = keyword.upper()
        results = []
        for _, row in df.iterrows():
            code = str(row.get("代码", ""))
            name = str(row.get("名称", ""))
            if kw in code.upper() or kw in name.upper():
                results.append(
                    {
                        "ticker": code,
                        "name": name,
                        "exchange": "A-Share",
                        "market": "stock",
                        "pricePrecision": 2,
                        "volumePrecision": 0,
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
        import akshare as ak

        loop = asyncio.get_event_loop()
        freq_map = {
            "1m": "1",
            "5m": "5",
            "15m": "15",
            "30m": "30",
            "1h": "60",
            "1d": "daily",
            "1w": "weekly",
        }
        freq = freq_map.get(period, "daily")
        start_date = _ts_to_date(start)
        end_date = _ts_to_date(end)

        try:
            if freq in ("daily", "weekly"):
                df = await loop.run_in_executor(
                    None,
                    lambda: ak.stock_zh_a_hist(
                        symbol=symbol,
                        period=freq,
                        start_date=start_date,
                        end_date=end_date,
                        adjust="qfq",
                    ),
                )
            else:
                df = await loop.run_in_executor(
                    None,
                    lambda: ak.stock_zh_a_hist_min_em(
                        symbol=symbol,
                        period=freq,
                        start_date=f"{start_date} 09:30:00",
                        end_date=f"{end_date} 15:00:00",
                        adjust="qfq",
                    ),
                )
        except Exception:
            logger.exception("AKShare kline fetch failed for %s", symbol)
            return []

        if df is None or df.empty:
            return []

        result = []
        for _, row in df.iterrows():
            date_val = row.get("日期") or row.get("时间")
            if date_val is None:
                continue
            if hasattr(date_val, "timestamp"):
                ts = int(date_val.timestamp() * 1000)
            else:
                ts = _date_to_ts(str(date_val).replace("-", "")[:8])

            result.append(
                {
                    "timestamp": ts,
                    "open": float(row.get("开盘", 0)),
                    "high": float(row.get("最高", 0)),
                    "low": float(row.get("最低", 0)),
                    "close": float(row.get("收盘", 0)),
                    "volume": float(row.get("成交量", 0)),
                    "turnover": float(row.get("成交额", 0)),
                }
            )
        return result[:limit]

    async def subscribe(
        self,
        symbol: str,
        period: str,
        callback: Callable[[dict], Any],
    ) -> None:
        key = f"{symbol}_{period}"
        if key in self._subscriptions:
            return
        logger.info("AKShare does not support real-time subscription for %s", key)

    async def unsubscribe(self, symbol: str, period: str) -> None:
        key = f"{symbol}_{period}"
        task = self._subscriptions.pop(key, None)
        if task:
            task.cancel()
