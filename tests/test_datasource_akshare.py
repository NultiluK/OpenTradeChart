from __future__ import annotations

import asyncio
import pytest
from unittest.mock import AsyncMock, MagicMock, patch
import pandas as pd

from backend.datasource.akshare_ds import AKShareDataSource, _ts_to_date, _date_to_ts


@pytest.fixture
def akshare_ds():
    return AKShareDataSource()


def test_name():
    ds = AKShareDataSource()
    assert ds.name == "akshare"
    assert ds.max_limit == 10000


def test_ts_to_date():
    ts = 1704067200000  # 2024-01-01 00:00:00 UTC
    assert _ts_to_date(ts) == "20240101"


def test_date_to_ts():
    ts = _date_to_ts("20240101")
    assert ts == 1704067200000


def test_ts_date_roundtrip():
    original_ts = 1704067200000
    date_str = _ts_to_date(original_ts)
    roundtrip_ts = _date_to_ts(date_str)
    assert roundtrip_ts == original_ts


async def test_search_symbols(akshare_ds):
    mock_df = pd.DataFrame({
        "代码": ["000001", "000002", "600001"],
        "名称": ["平安银行", "万科A", "邯郸钢铁"],
    })

    mock_ak = MagicMock()
    mock_ak.stock_zh_a_spot_em = MagicMock(return_value=mock_df)

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        results = await akshare_ds.search_symbols("平安")

    assert len(results) == 1
    assert results[0]["ticker"] == "000001"
    assert results[0]["name"] == "平安银行"
    assert results[0]["exchange"] == "A-Share"


async def test_search_symbols_by_code(akshare_ds):
    mock_df = pd.DataFrame({
        "代码": ["000001", "000002", "600001"],
        "名称": ["平安银行", "万科A", "邯郸钢铁"],
    })

    mock_ak = MagicMock()
    mock_ak.stock_zh_a_spot_em = MagicMock(return_value=mock_df)

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        results = await akshare_ds.search_symbols("600001")

    assert len(results) == 1
    assert results[0]["ticker"] == "600001"


async def test_search_symbols_no_match(akshare_ds):
    mock_df = pd.DataFrame({
        "代码": ["000001"],
        "名称": ["平安银行"],
    })

    mock_ak = MagicMock()
    mock_ak.stock_zh_a_spot_em = MagicMock(return_value=mock_df)

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        results = await akshare_ds.search_symbols("ZZZZZ")

    assert len(results) == 0


async def test_search_symbols_exception(akshare_ds):
    mock_ak = MagicMock()
    mock_ak.stock_zh_a_spot_em = MagicMock(side_effect=Exception("API error"))

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        results = await akshare_ds.search_symbols("test")

    assert results == []


async def test_fetch_kline_page_daily(akshare_ds):
    mock_df = pd.DataFrame({
        "日期": pd.to_datetime(["2024-01-01", "2024-01-02"]),
        "开盘": [10.0, 10.5],
        "最高": [11.0, 11.5],
        "最低": [9.5, 10.0],
        "收盘": [10.5, 11.0],
        "成交量": [1000, 1200],
        "成交额": [10500, 13200],
    })

    mock_ak = MagicMock()
    mock_ak.stock_zh_a_hist = MagicMock(return_value=mock_df)

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        result = await akshare_ds._fetch_kline_page(
            "000001", "1d", 1704067200000, 1704240000000, 100
        )

    assert len(result) == 2
    assert result[0]["open"] == 10.0
    assert result[0]["close"] == 10.5
    assert result[1]["volume"] == 1200


async def test_fetch_kline_page_empty(akshare_ds):
    mock_ak = MagicMock()
    mock_ak.stock_zh_a_hist = MagicMock(return_value=pd.DataFrame())

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        result = await akshare_ds._fetch_kline_page(
            "000001", "1d", 1704067200000, 1704240000000, 100
        )

    assert result == []


async def test_fetch_kline_page_exception(akshare_ds):
    mock_ak = MagicMock()
    mock_ak.stock_zh_a_hist = MagicMock(side_effect=Exception("Network error"))

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        result = await akshare_ds._fetch_kline_page(
            "000001", "1d", 1704067200000, 1704240000000, 100
        )

    assert result == []


async def test_subscribe_is_noop(akshare_ds):
    callback = AsyncMock()
    await akshare_ds.subscribe("000001", "1d", callback)
    assert len(akshare_ds._subscriptions) == 0


async def test_unsubscribe_nonexistent(akshare_ds):
    await akshare_ds.unsubscribe("000001", "1d")


async def test_search_symbols_max_50(akshare_ds):
    """Search should return at most 50 results."""
    mock_df = pd.DataFrame({
        "代码": [f"{i:06d}" for i in range(100)],
        "名称": [f"Stock{i}" for i in range(100)],
    })

    mock_ak = MagicMock()
    mock_ak.stock_zh_a_spot_em = MagicMock(return_value=mock_df)

    with patch.dict("sys.modules", {"akshare": mock_ak}):
        results = await akshare_ds.search_symbols("Stock")

    assert len(results) == 50
