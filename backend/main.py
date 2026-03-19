from __future__ import annotations

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from backend.cache.manager import CacheManager
from backend.config import FRONTEND_DIST
from backend.datasource.registry import DataSourceRegistry
from backend.indicator.engine import IndicatorEngine

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(name)s %(levelname)s %(message)s")
logger = logging.getLogger(__name__)


class SafeStaticFiles(StaticFiles):
    async def __call__(self, scope, receive, send):
        # StaticFiles 仅支持 HTTP；对 websocket 请求直接关闭，避免抛出断言异常。
        if scope.get("type") != "http":
            if scope.get("type") == "websocket":
                await send({"type": "websocket.close", "code": 1000})
            return
        await super().__call__(scope, receive, send)


class AppState:
    def __init__(self) -> None:
        self.cache = CacheManager()
        self.registry = DataSourceRegistry()
        self.indicator_engine = IndicatorEngine()


app_state = AppState()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await app_state.cache.init_db()
    logger.info("Database initialized")
    logger.info("Data sources: %s", app_state.registry.list_sources())
    logger.info("Indicators: %s", [i["name"] for i in app_state.indicator_engine.list_indicators()])
    yield
    logger.info("Shutting down")


app = FastAPI(title="OpenTradeChart", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

from backend.api.data import router as data_router
from backend.api.indicator import router as indicator_router
from backend.api.drawing import router as drawing_router
from backend.api.websocket import router as ws_router
from backend.api.backtest import router as backtest_router

app.include_router(data_router)
app.include_router(indicator_router)
app.include_router(drawing_router)
app.include_router(ws_router)
app.include_router(backtest_router)


@app.get("/api/health")
async def health():
    return {"status": "ok"}


if FRONTEND_DIST.exists():
    app.mount("/", SafeStaticFiles(directory=str(FRONTEND_DIST), html=True), name="frontend")


def main():
    import uvicorn

    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)


if __name__ == "__main__":
    main()
