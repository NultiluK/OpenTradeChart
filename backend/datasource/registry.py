from __future__ import annotations

from backend.datasource.base import DataSource
from backend.datasource.binance_ds import BinanceDataSource
from backend.datasource.akshare_ds import AKShareDataSource


class DataSourceRegistry:
    def __init__(self) -> None:
        self._sources: dict[str, DataSource] = {}
        self._register_defaults()

    def _register_defaults(self) -> None:
        self.register(BinanceDataSource())
        self.register(AKShareDataSource())

    def register(self, source: DataSource) -> None:
        self._sources[source.name] = source

    def get(self, name: str) -> DataSource | None:
        return self._sources.get(name)

    def list_sources(self) -> list[str]:
        return list(self._sources.keys())

    def get_default(self) -> DataSource:
        from backend.config import DEFAULT_DATASOURCE

        source = self._sources.get(DEFAULT_DATASOURCE)
        if source is None:
            source = next(iter(self._sources.values()))
        return source
