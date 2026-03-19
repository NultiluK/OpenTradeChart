from __future__ import annotations

import pytest
from unittest.mock import patch

import backend.drawing.store as drawing_store
from backend.cache.manager import CacheManager
from backend.main import app, app_state

from httpx import ASGITransport, AsyncClient


SAMPLE_KLINE = [
    {
        "timestamp": i * 86400000,
        "open": 100.0 + i,
        "high": 110.0 + i,
        "low": 90.0 + i,
        "close": 105.0 + i,
        "volume": 1000.0 + i * 100,
        "turnover": 0.0,
    }
    for i in range(30)
]


@pytest.fixture
async def cache(tmp_path):
    mgr = CacheManager()
    mgr._db_path = str(tmp_path / "test.db")
    await mgr.init_db()
    return mgr


@pytest.fixture
async def client(tmp_path):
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


@pytest.fixture
def drawings_dir(tmp_path):
    with patch.object(drawing_store, "DRAWINGS_DIR", tmp_path):
        yield tmp_path
