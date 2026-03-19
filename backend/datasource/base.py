from __future__ import annotations

import asyncio
from abc import ABC, abstractmethod
from typing import Any, Callable


class DataSource(ABC):
    name: str = ""
    max_limit: int = 1000

    @abstractmethod
    async def search_symbols(self, keyword: str) -> list[dict]:
        """Return list of SymbolInfo-like dicts."""
        ...

    @abstractmethod
    async def _fetch_kline_page(
        self,
        symbol: str,
        period: str,
        start: int,
        end: int,
        limit: int,
    ) -> list[dict]:
        """Fetch a single page of kline data. Must return list sorted by timestamp ASC."""
        ...

    async def get_kline(
        self,
        symbol: str,
        period: str,
        start: int,
        end: int,
    ) -> list[dict]:
        """Generic paginated fetch. Sub-classes only need to implement _fetch_kline_page."""
        all_data: list[dict] = []
        current_start = start
        while current_start < end:
            batch = await self._fetch_kline_page(
                symbol, period, current_start, end, self.max_limit
            )
            if not batch:
                break
            all_data.extend(batch)
            current_start = batch[-1]["timestamp"] + 1
            if len(batch) < self.max_limit:
                break
            await asyncio.sleep(0.1)
        return all_data

    @abstractmethod
    async def subscribe(
        self,
        symbol: str,
        period: str,
        callback: Callable[[dict], Any],
    ) -> None:
        ...

    @abstractmethod
    async def unsubscribe(self, symbol: str, period: str) -> None:
        ...
