from __future__ import annotations

import pytest
from unittest.mock import AsyncMock, MagicMock, patch

from backend.datasource.base import DataSource
from backend.datasource.registry import DataSourceRegistry


class FakeDataSource(DataSource):
    name = "fake"
    max_limit = 100

    async def search_symbols(self, keyword):
        return [{"ticker": "FAKE", "name": "Fake Symbol"}]

    async def _fetch_kline_page(self, symbol, period, start, end, limit):
        return []

    async def subscribe(self, symbol, period, callback):
        pass

    async def unsubscribe(self, symbol, period):
        pass


class AnotherFakeDS(DataSource):
    name = "another"
    max_limit = 50

    async def search_symbols(self, keyword):
        return []

    async def _fetch_kline_page(self, symbol, period, start, end, limit):
        return []

    async def subscribe(self, symbol, period, callback):
        pass

    async def unsubscribe(self, symbol, period):
        pass


@patch("backend.datasource.registry.BinanceDataSource")
@patch("backend.datasource.registry.AKShareDataSource")
def test_registry_defaults_registered(mock_akshare_cls, mock_binance_cls):
    mock_binance = MagicMock()
    mock_binance.name = "binance"
    mock_binance_cls.return_value = mock_binance

    mock_akshare = MagicMock()
    mock_akshare.name = "akshare"
    mock_akshare_cls.return_value = mock_akshare

    registry = DataSourceRegistry()
    sources = registry.list_sources()
    assert "binance" in sources
    assert "akshare" in sources


@patch("backend.datasource.registry.BinanceDataSource")
@patch("backend.datasource.registry.AKShareDataSource")
def test_registry_register_custom(mock_akshare_cls, mock_binance_cls):
    mock_binance = MagicMock()
    mock_binance.name = "binance"
    mock_binance_cls.return_value = mock_binance

    mock_akshare = MagicMock()
    mock_akshare.name = "akshare"
    mock_akshare_cls.return_value = mock_akshare

    registry = DataSourceRegistry()
    fake_ds = FakeDataSource()
    registry.register(fake_ds)

    assert "fake" in registry.list_sources()
    assert registry.get("fake") is fake_ds


@patch("backend.datasource.registry.BinanceDataSource")
@patch("backend.datasource.registry.AKShareDataSource")
def test_registry_get_nonexistent(mock_akshare_cls, mock_binance_cls):
    mock_binance = MagicMock()
    mock_binance.name = "binance"
    mock_binance_cls.return_value = mock_binance

    mock_akshare = MagicMock()
    mock_akshare.name = "akshare"
    mock_akshare_cls.return_value = mock_akshare

    registry = DataSourceRegistry()
    assert registry.get("nonexistent") is None


@patch("backend.datasource.registry.BinanceDataSource")
@patch("backend.datasource.registry.AKShareDataSource")
def test_registry_get_default(mock_akshare_cls, mock_binance_cls):
    mock_binance = MagicMock()
    mock_binance.name = "binance"
    mock_binance_cls.return_value = mock_binance

    mock_akshare = MagicMock()
    mock_akshare.name = "akshare"
    mock_akshare_cls.return_value = mock_akshare

    registry = DataSourceRegistry()
    default = registry.get_default()
    assert default is not None
    assert default.name == "binance"


@patch("backend.datasource.registry.BinanceDataSource")
@patch("backend.datasource.registry.AKShareDataSource")
def test_registry_get_default_fallback(mock_akshare_cls, mock_binance_cls):
    """When DEFAULT_DATASOURCE is not registered, fall back to first source."""
    mock_binance = MagicMock()
    mock_binance.name = "binance"
    mock_binance_cls.return_value = mock_binance

    mock_akshare = MagicMock()
    mock_akshare.name = "akshare"
    mock_akshare_cls.return_value = mock_akshare

    registry = DataSourceRegistry()
    registry._sources.pop("binance", None)

    with patch("backend.config.DEFAULT_DATASOURCE", "nonexistent"):
        default = registry.get_default()
    assert default is not None


@patch("backend.datasource.registry.BinanceDataSource")
@patch("backend.datasource.registry.AKShareDataSource")
def test_registry_overwrite_source(mock_akshare_cls, mock_binance_cls):
    mock_binance = MagicMock()
    mock_binance.name = "binance"
    mock_binance_cls.return_value = mock_binance

    mock_akshare = MagicMock()
    mock_akshare.name = "akshare"
    mock_akshare_cls.return_value = mock_akshare

    registry = DataSourceRegistry()
    new_binance = FakeDataSource()
    new_binance.name = "binance"
    registry.register(new_binance)

    assert registry.get("binance") is new_binance
