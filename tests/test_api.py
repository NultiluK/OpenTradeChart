from __future__ import annotations

import pytest
from unittest.mock import AsyncMock, patch

from httpx import ASGITransport, AsyncClient


@pytest.fixture
async def client(tmp_path):
    import backend.drawing.store as drawing_store
    from backend.main import app, app_state

    db_path = tmp_path / "test.db"
    drawings_dir = tmp_path / "drawings"
    drawings_dir.mkdir()

    original_db_path = app_state.cache._db_path
    original_drawings_dir = drawing_store.DRAWINGS_DIR

    app_state.cache._db_path = str(db_path)
    drawing_store.DRAWINGS_DIR = drawings_dir

    await app_state.cache.init_db()

    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac

    app_state.cache._db_path = original_db_path
    drawing_store.DRAWINGS_DIR = original_drawings_dir


# --- Health ---

async def test_health(client: AsyncClient):
    resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


# --- Data Sources ---

async def test_sources(client: AsyncClient):
    resp = await client.get("/api/data/sources")
    assert resp.status_code == 200
    data = resp.json()
    assert "sources" in data
    assert isinstance(data["sources"], list)
    assert len(data["sources"]) > 0


async def test_sources_contains_binance(client: AsyncClient):
    resp = await client.get("/api/data/sources")
    data = resp.json()
    assert "binance" in data["sources"]


async def test_sources_contains_akshare(client: AsyncClient):
    resp = await client.get("/api/data/sources")
    data = resp.json()
    assert "akshare" in data["sources"]


# --- Symbol Search ---

async def test_search_symbols(client: AsyncClient):
    from backend.main import app_state

    mock_ds = AsyncMock()
    mock_ds.search_symbols = AsyncMock(return_value=[
        {"ticker": "BTC/USDT", "name": "BTC/USDT", "exchange": "Binance", "market": "spot"}
    ])

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.get("/api/data/symbols/search?keyword=BTC")

    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["ticker"] == "BTC/USDT"


async def test_search_symbols_with_source(client: AsyncClient):
    from backend.main import app_state

    mock_ds = AsyncMock()
    mock_ds.search_symbols = AsyncMock(return_value=[
        {"ticker": "000001", "name": "平安银行", "exchange": "A-Share"}
    ])

    with patch.object(app_state.registry, "get", return_value=mock_ds):
        resp = await client.get("/api/data/symbols/search?keyword=平安&source=akshare")

    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1


async def test_search_symbols_missing_keyword(client: AsyncClient):
    resp = await client.get("/api/data/symbols/search")
    assert resp.status_code == 422


async def test_search_symbols_invalid_source(client: AsyncClient):
    from backend.main import app_state

    with patch.object(app_state.registry, "get", return_value=None):
        resp = await client.get("/api/data/symbols/search?keyword=BTC&source=nonexistent")

    assert resp.status_code == 404


# --- KLine ---

async def test_kline_with_mock_data(client: AsyncClient):
    from backend.main import app_state

    mock_kline = [
        {"timestamp": 1000, "open": 100.0, "high": 110.0, "low": 90.0, "close": 105.0, "volume": 1000.0, "turnover": 0.0},
        {"timestamp": 2000, "open": 105.0, "high": 115.0, "low": 95.0, "close": 110.0, "volume": 1200.0, "turnover": 0.0},
    ]

    mock_ds = AsyncMock()
    mock_ds.get_kline = AsyncMock(return_value=mock_kline)

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.get("/api/data/kline?symbol=BTC/USDT&period=1d&start=1000&end=3000")

    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 2
    assert data[0]["timestamp"] == 1000


async def test_kline_from_cache(client: AsyncClient):
    import time
    from backend.main import app_state

    now_ms = int(time.time() * 1000)
    kline_data = [
        {"timestamp": now_ms - (500 - i) * 86400000, "open": 100.0, "high": 110.0, "low": 90.0, "close": 105.0, "volume": 1000.0, "turnover": 0.0}
        for i in range(500)
    ]
    await app_state.cache.save_kline("CACHED/SYM", "1d", kline_data)

    start = kline_data[0]["timestamp"]
    end = kline_data[-1]["timestamp"]

    mock_ds = AsyncMock()
    mock_ds.get_kline = AsyncMock(return_value=[])

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.get(
            f"/api/data/kline?symbol=CACHED/SYM&period=1d&start={start}&end={end}"
        )
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) >= 1


async def test_kline_default_params(client: AsyncClient):
    """When start/end are 0, API should calculate defaults."""
    from backend.main import app_state

    mock_ds = AsyncMock()
    mock_ds.get_kline = AsyncMock(return_value=[])

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.get("/api/data/kline?symbol=BTC/USDT")

    assert resp.status_code == 200


# --- Indicators ---

async def test_indicators_list(client: AsyncClient):
    resp = await client.get("/api/indicators")
    assert resp.status_code == 200
    indicators = resp.json()
    assert isinstance(indicators, list)
    names = [i["name"] for i in indicators]
    assert "DoubleMA" in names


async def test_indicators_list_structure(client: AsyncClient):
    resp = await client.get("/api/indicators")
    indicators = resp.json()
    for ind in indicators:
        assert "name" in ind
        assert "short_name" in ind
        assert "params" in ind
        assert "figures" in ind
        assert "is_overlay" in ind


async def test_calc_indicator_success(client: AsyncClient):
    from backend.main import app_state

    mock_kline = [
        {"timestamp": i * 86400000, "open": 100.0, "high": 110.0, "low": 90.0, "close": 100.0 + i, "volume": 1000.0, "turnover": 0.0}
        for i in range(30)
    ]

    mock_ds = AsyncMock()
    mock_ds.get_kline = AsyncMock(return_value=mock_kline)

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.post(
            "/api/indicators/calc",
            json={
                "symbol": "IND/TEST",
                "period": "1d",
                "indicator_name": "DoubleMA",
                "params": [5, 20],
            },
        )
    assert resp.status_code == 200
    result = resp.json()
    assert isinstance(result, dict)
    assert len(result) > 0


async def test_calc_indicator_no_data(client: AsyncClient):
    from backend.main import app_state

    mock_ds = AsyncMock()
    mock_ds.get_kline = AsyncMock(return_value=[])

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.post(
            "/api/indicators/calc",
            json={
                "symbol": "TEST/USDT",
                "period": "1d",
                "indicator_name": "DoubleMA",
            },
        )
    assert resp.status_code == 404


async def test_calc_indicator_not_found(client: AsyncClient):
    from backend.main import app_state

    kline_data = [
        {"timestamp": i * 1000, "open": 100.0, "high": 110.0, "low": 90.0, "close": 100.0, "volume": 1000.0, "turnover": 0.0}
        for i in range(5)
    ]
    await app_state.cache.save_kline("IND/TEST2", "1d", kline_data)

    mock_ds = AsyncMock()
    mock_ds.get_kline = AsyncMock(return_value=[])

    with patch.object(app_state.registry, "get_default", return_value=mock_ds):
        resp = await client.post(
            "/api/indicators/calc",
            json={
                "symbol": "IND/TEST2",
                "period": "1d",
                "indicator_name": "NonExistentIndicator",
            },
        )
    assert resp.status_code == 404


# --- Drawings ---

async def test_drawings_get_empty(client: AsyncClient):
    resp = await client.get("/api/drawings/TEST")
    assert resp.status_code == 200
    assert resp.json() == []


async def test_drawings_round_trip(client: AsyncClient):
    payload = {
        "drawings": [
            {
                "id": "d1",
                "name": "trendline",
                "points": [{"x": 1, "y": 100}],
                "styles": {},
                "lock": False,
                "visible": True,
                "extendData": {},
            }
        ]
    }

    resp = await client.post("/api/drawings/TEST_SYM", json=payload)
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"

    resp = await client.get("/api/drawings/TEST_SYM")
    assert resp.status_code == 200
    loaded = resp.json()
    assert len(loaded) == 1
    assert loaded[0]["id"] == "d1"
    assert loaded[0]["name"] == "trendline"


async def test_drawings_save_multiple(client: AsyncClient):
    payload = {
        "drawings": [
            {"id": "d1", "name": "line1", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}},
            {"id": "d2", "name": "line2", "points": [], "styles": {}, "lock": True, "visible": True, "extendData": {}},
        ]
    }

    resp = await client.post("/api/drawings/MULTI", json=payload)
    assert resp.status_code == 200
    assert resp.json()["count"] == 2

    resp = await client.get("/api/drawings/MULTI")
    loaded = resp.json()
    assert len(loaded) == 2


async def test_drawings_delete(client: AsyncClient):
    payload = {
        "drawings": [
            {"id": "del1", "name": "line", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}},
            {"id": "del2", "name": "line", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}},
        ]
    }
    await client.post("/api/drawings/DEL_TEST", json=payload)

    resp = await client.delete("/api/drawings/DEL_TEST/del1")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"

    resp = await client.get("/api/drawings/DEL_TEST")
    assert len(resp.json()) == 1
    assert resp.json()[0]["id"] == "del2"


async def test_drawings_delete_not_found(client: AsyncClient):
    resp = await client.delete("/api/drawings/NOSYM/no_id")
    assert resp.status_code == 404


async def test_drawings_list_symbols(client: AsyncClient):
    payload = {
        "drawings": [
            {"id": "d1", "name": "line", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}}
        ]
    }
    await client.post("/api/drawings/SYM_A", json=payload)
    await client.post("/api/drawings/SYM_B", json=payload)

    resp = await client.get("/api/drawings")
    assert resp.status_code == 200
    symbols = resp.json()
    assert isinstance(symbols, list)
    assert len(symbols) >= 2


async def test_drawings_overwrite(client: AsyncClient):
    payload1 = {
        "drawings": [
            {"id": "d1", "name": "old_line", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}}
        ]
    }
    await client.post("/api/drawings/OW_TEST", json=payload1)

    payload2 = {
        "drawings": [
            {"id": "d2", "name": "new_line", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}},
            {"id": "d3", "name": "another", "points": [], "styles": {}, "lock": False, "visible": True, "extendData": {}},
        ]
    }
    await client.post("/api/drawings/OW_TEST", json=payload2)

    resp = await client.get("/api/drawings/OW_TEST")
    loaded = resp.json()
    assert len(loaded) == 2
    assert loaded[0]["id"] == "d2"


# --- Backtest (all 501) ---

async def test_backtest_run_501(client: AsyncClient):
    resp = await client.post(
        "/api/backtest/run",
        json={
            "strategy_name": "test",
            "symbol": "BTC/USDT",
            "period": "1d",
            "start_time": 1000,
            "end_time": 2000,
        },
    )
    assert resp.status_code == 501


async def test_backtest_get_result_501(client: AsyncClient):
    resp = await client.get("/api/backtest/results/some-id")
    assert resp.status_code == 501


async def test_backtest_list_results_501(client: AsyncClient):
    resp = await client.get("/api/backtest/results")
    assert resp.status_code == 501


async def test_backtest_delete_result_501(client: AsyncClient):
    resp = await client.delete("/api/backtest/results/some-id")
    assert resp.status_code == 501
