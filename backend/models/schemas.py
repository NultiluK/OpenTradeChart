from __future__ import annotations

from pydantic import BaseModel


class SymbolInfo(BaseModel):
    ticker: str
    name: str
    exchange: str = ""
    market: str = ""
    pricePrecision: int = 2
    volumePrecision: int = 2


class KLineData(BaseModel):
    timestamp: int
    open: float
    high: float
    low: float
    close: float
    volume: float
    turnover: float = 0.0


class Period(BaseModel):
    multiplier: int
    timespan: str
    text: str


class IndicatorFigure(BaseModel):
    key: str
    title: str = ""
    type: str = "line"
    baseValue: float | None = None
    styles: dict | None = None


class IndicatorMeta(BaseModel):
    name: str
    short_name: str = ""
    params: list = []
    figures: list[IndicatorFigure] = []
    is_overlay: bool = False


class IndicatorCalcRequest(BaseModel):
    symbol: str
    period: str
    indicator_name: str
    params: list = []


class DrawingData(BaseModel):
    id: str
    name: str
    points: list[dict] = []
    styles: dict = {}
    lock: bool = False
    visible: bool = True
    extendData: dict = {}


class DrawingSaveRequest(BaseModel):
    drawings: list[DrawingData]


# --- Backtest models (reserved) ---

class BacktestConfig(BaseModel):
    strategy_name: str
    symbol: str
    period: str
    start_time: int
    end_time: int
    initial_capital: float = 100000.0
    commission: float = 0.001
    slippage: float = 0.0
    params: dict = {}


class Trade(BaseModel):
    timestamp: int
    direction: str
    price: float
    quantity: float
    commission: float = 0.0


class BacktestResult(BaseModel):
    task_id: str
    status: str = "pending"
    config: BacktestConfig | None = None
    trades: list[Trade] = []
    metrics: dict = {}
    equity_curve: list[dict] = []
