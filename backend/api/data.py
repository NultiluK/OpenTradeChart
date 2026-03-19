from __future__ import annotations

from fastapi import APIRouter, Query, HTTPException

router = APIRouter(prefix="/api/data", tags=["data"])


@router.get("/sources")
async def list_sources():
    from backend.main import app_state

    return {"sources": app_state.registry.list_sources()}


@router.get("/symbols/search")
async def search_symbols(
    keyword: str = Query(..., min_length=1),
    source: str | None = None,
):
    from backend.main import app_state

    ds = app_state.registry.get(source) if source else app_state.registry.get_default()
    if ds is None:
        raise HTTPException(404, f"Data source '{source}' not found")
    results = await ds.search_symbols(keyword)
    return results


@router.get("/kline")
async def get_kline(
    symbol: str = Query(...),
    period: str = Query(default="1d"),
    start: int = Query(default=0),
    end: int = Query(default=0),
    source: str | None = None,
):
    from backend.main import app_state
    from backend.config import PERIOD_MAP
    import time

    if end == 0:
        end = int(time.time() * 1000)
    if start == 0:
        period_sec = PERIOD_MAP.get(period, 86400)
        start = end - period_sec * 500 * 1000

    cache = app_state.cache
    cached = await cache.get_kline(symbol, period, start, end)
    if cached:
        cached_start = cached[0]["timestamp"]
        cached_end = cached[-1]["timestamp"]
        if cached_start <= start and cached_end >= end - (PERIOD_MAP.get(period, 86400) * 1000):
            return cached

    ds = app_state.registry.get(source) if source else app_state.registry.get_default()
    if ds is None:
        raise HTTPException(404, f"Data source '{source}' not found")

    data = await ds.get_kline(symbol, period, start, end)
    if data:
        await cache.save_kline(symbol, period, data)

    return data
