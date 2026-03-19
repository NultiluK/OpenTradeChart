from __future__ import annotations

from fastapi import APIRouter, HTTPException

from backend.models.schemas import IndicatorCalcRequest

router = APIRouter(prefix="/api/indicators", tags=["indicators"])


@router.get("")
async def list_indicators():
    from backend.main import app_state

    return app_state.indicator_engine.list_indicators()


@router.post("/calc")
async def calc_indicator(req: IndicatorCalcRequest):
    from backend.main import app_state
    import time

    if not req.symbol or not req.indicator_name:
        raise HTTPException(400, "symbol and indicator_name are required")

    end = int(time.time() * 1000)
    from backend.config import PERIOD_MAP

    period_sec = PERIOD_MAP.get(req.period, 86400)
    start = end - period_sec * 1000 * 1000

    cache = app_state.cache
    kline_data = await cache.get_kline(req.symbol, req.period, start, end)

    if not kline_data:
        ds = app_state.registry.get_default()
        kline_data = await ds.get_kline(req.symbol, req.period, start, end)
        if kline_data:
            await cache.save_kline(req.symbol, req.period, kline_data)

    if not kline_data:
        raise HTTPException(404, "No kline data available")

    try:
        result = app_state.indicator_engine.calc(
            req.indicator_name, kline_data, req.params or None
        )
    except ValueError as e:
        raise HTTPException(404, str(e))
    except Exception as e:
        raise HTTPException(500, f"Indicator calculation error: {e}")

    return result
