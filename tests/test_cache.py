from __future__ import annotations

import pytest
import aiosqlite

from backend.cache.manager import CacheManager

SAMPLE_KLINE = [
    {
        "timestamp": 1000,
        "open": 100.0,
        "high": 110.0,
        "low": 90.0,
        "close": 105.0,
        "volume": 1000.0,
        "turnover": 105000.0,
    },
    {
        "timestamp": 2000,
        "open": 105.0,
        "high": 115.0,
        "low": 95.0,
        "close": 110.0,
        "volume": 1200.0,
        "turnover": 132000.0,
    },
    {
        "timestamp": 3000,
        "open": 110.0,
        "high": 120.0,
        "low": 100.0,
        "close": 115.0,
        "volume": 800.0,
        "turnover": 92000.0,
    },
]


@pytest.fixture
async def cache(tmp_path):
    mgr = CacheManager()
    mgr._db_path = str(tmp_path / "test.db")
    await mgr.init_db()
    return mgr


# --- Table Creation ---

async def test_init_db_creates_tables(cache: CacheManager):
    async with aiosqlite.connect(cache._db_path) as db:
        cursor = await db.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        )
        tables = [row[0] for row in await cursor.fetchall()]
    assert "kline_cache" in tables
    assert "cache_meta" in tables


async def test_init_db_creates_index(cache: CacheManager):
    async with aiosqlite.connect(cache._db_path) as db:
        cursor = await db.execute(
            "SELECT name FROM sqlite_master WHERE type='index'"
        )
        indexes = [row[0] for row in await cursor.fetchall()]
    assert "idx_kline_ts" in indexes


async def test_init_db_idempotent(cache: CacheManager):
    """Calling init_db twice should not raise."""
    await cache.init_db()


# --- Save and Get ---

async def test_save_and_get_kline(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    result = await cache.get_kline("BTC/USDT", "1d", 1000, 3000)
    assert len(result) == 3
    assert result[0]["timestamp"] == 1000
    assert result[0]["close"] == 105.0
    assert result[2]["timestamp"] == 3000
    assert result[2]["close"] == 115.0


async def test_get_kline_partial_range(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    result = await cache.get_kline("BTC/USDT", "1d", 1500, 2500)
    assert len(result) == 1
    assert result[0]["timestamp"] == 2000


async def test_get_kline_empty(cache: CacheManager):
    result = await cache.get_kline("BTC/USDT", "1d", 1000, 3000)
    assert result == []


async def test_get_kline_no_match_range(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    result = await cache.get_kline("BTC/USDT", "1d", 9000, 10000)
    assert result == []


async def test_save_empty_data(cache: CacheManager):
    """Saving empty list should be a no-op."""
    await cache.save_kline("BTC/USDT", "1d", [])
    result = await cache.get_kline("BTC/USDT", "1d", 0, 99999)
    assert result == []


async def test_save_kline_upsert(cache: CacheManager):
    """Saving overlapping data should update existing records."""
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)

    updated = [
        {
            "timestamp": 2000,
            "open": 200.0,
            "high": 220.0,
            "low": 180.0,
            "close": 210.0,
            "volume": 5000.0,
            "turnover": 0.0,
        }
    ]
    await cache.save_kline("BTC/USDT", "1d", updated)

    result = await cache.get_kline("BTC/USDT", "1d", 2000, 2000)
    assert len(result) == 1
    assert result[0]["close"] == 210.0


async def test_save_kline_without_turnover(cache: CacheManager):
    """Data without turnover field should default to 0."""
    data = [
        {
            "timestamp": 1000,
            "open": 100.0,
            "high": 110.0,
            "low": 90.0,
            "close": 105.0,
            "volume": 1000.0,
        }
    ]
    await cache.save_kline("BTC/USDT", "1d", data)
    result = await cache.get_kline("BTC/USDT", "1d", 1000, 1000)
    assert len(result) == 1
    assert result[0]["turnover"] == 0.0


# --- Cache Range ---

async def test_get_cached_range_empty(cache: CacheManager):
    earliest, latest = await cache.get_cached_range("BTC/USDT", "1d")
    assert earliest is None
    assert latest is None


async def test_get_cached_range_after_save(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    earliest, latest = await cache.get_cached_range("BTC/USDT", "1d")
    assert earliest == 1000
    assert latest == 3000


async def test_cached_range_expands(cache: CacheManager):
    """Saving new data should expand the cached range."""
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    extra = [
        {
            "timestamp": 5000,
            "open": 120.0,
            "high": 130.0,
            "low": 110.0,
            "close": 125.0,
            "volume": 900.0,
            "turnover": 0.0,
        }
    ]
    await cache.save_kline("BTC/USDT", "1d", extra)
    earliest, latest = await cache.get_cached_range("BTC/USDT", "1d")
    assert earliest == 1000
    assert latest == 5000


# --- Isolation ---

async def test_multiple_symbols_isolated(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    await cache.save_kline(
        "ETH/USDT",
        "1h",
        [
            {
                "timestamp": 5000,
                "open": 50.0,
                "high": 55.0,
                "low": 45.0,
                "close": 52.0,
                "volume": 500.0,
            }
        ],
    )

    btc_data = await cache.get_kline("BTC/USDT", "1d", 0, 99999)
    eth_data = await cache.get_kline("ETH/USDT", "1h", 0, 99999)
    btc_1h = await cache.get_kline("BTC/USDT", "1h", 0, 99999)

    assert len(btc_data) == 3
    assert len(eth_data) == 1
    assert len(btc_1h) == 0


async def test_multiple_periods_isolated(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    await cache.save_kline(
        "BTC/USDT",
        "1h",
        [
            {
                "timestamp": 9000,
                "open": 200.0,
                "high": 210.0,
                "low": 190.0,
                "close": 205.0,
                "volume": 300.0,
            }
        ],
    )

    daily = await cache.get_kline("BTC/USDT", "1d", 0, 99999)
    hourly = await cache.get_kline("BTC/USDT", "1h", 0, 99999)

    assert len(daily) == 3
    assert len(hourly) == 1
    assert hourly[0]["timestamp"] == 9000


# --- get_all_cached_symbols ---

async def test_get_all_cached_symbols_empty(cache: CacheManager):
    result = await cache.get_all_cached_symbols()
    assert result == []


async def test_get_all_cached_symbols(cache: CacheManager):
    await cache.save_kline("BTC/USDT", "1d", SAMPLE_KLINE)
    await cache.save_kline("ETH/USDT", "1h", [
        {"timestamp": 1000, "open": 50.0, "high": 55.0, "low": 45.0, "close": 52.0, "volume": 500.0}
    ])

    result = await cache.get_all_cached_symbols()
    assert len(result) == 2
    symbols = [(r["symbol"], r["period"]) for r in result]
    assert ("BTC/USDT", "1d") in symbols
    assert ("ETH/USDT", "1h") in symbols


# --- Data ordering ---

async def test_kline_returned_sorted(cache: CacheManager):
    """Data should be returned sorted by timestamp ASC."""
    reversed_data = list(reversed(SAMPLE_KLINE))
    await cache.save_kline("BTC/USDT", "1d", reversed_data)
    result = await cache.get_kline("BTC/USDT", "1d", 0, 99999)
    timestamps = [r["timestamp"] for r in result]
    assert timestamps == sorted(timestamps)
