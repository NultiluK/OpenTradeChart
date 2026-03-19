# 本地 TradingView 应用

> 基于 Python (FastAPI) + KLineChart Pro 构建本地 TradingView，支持 Python 自定义指标、多数据源、多品种多周期缓存、绘图持久化，并预留回测接口。
> 支持 Windows 和 Linux 跨平台运行。

## 整体架构

```mermaid
graph TB
  subgraph frontend [Frontend - Vite + KLineChart Pro]
    KPro[KLineChart Pro]
    Datafeed[Custom Datafeed]
    IndBridge[Indicator Bridge]
    DrawSync[Drawing Sync]
  end

  subgraph backend [Backend - FastAPI + uv]
    API[REST API + WebSocket]
    DSManager[DataSource Manager]
    Cache[Cache Manager - SQLite]
    IndEngine[Indicator Engine]
    DrawStore[Drawing Store - JSON]
    BTInterface[Backtest Interface - Reserved]
  end

  subgraph datasources [Data Sources]
    AKShare[AKShare - Default]
    Binance[Binance - Default]
    CustomDS[Custom Data Source]
  end

  subgraph usercode [User Code]
    PyInd[Python Indicators]
  end

  KPro --> Datafeed
  KPro --> IndBridge
  KPro --> DrawSync
  Datafeed -->|REST/WS| API
  IndBridge -->|REST| API
  DrawSync -->|REST| API
  API --> DSManager
  API --> Cache
  API --> IndEngine
  API --> DrawStore
  DSManager --> AKShare
  DSManager --> Binance
  DSManager --> CustomDS
  IndEngine --> PyInd
  DSManager --> Cache
```

## 数据流

```mermaid
sequenceDiagram
  participant User
  participant Frontend as Frontend KLineChart
  participant Backend as Python Backend
  participant Cache as SQLite Cache
  participant DS as Data Source

  User->>Frontend: 选择品种+周期
  Frontend->>Backend: getHistoryKLineData(symbol, period)
  Backend->>Cache: 查询缓存
  alt 缓存命中
    Cache-->>Backend: 返回缓存数据
  else 缓存未命中
    Backend->>DS: 拉取数据（支持分页循环请求）
    DS-->>Backend: OHLCV 数据
    Backend->>Cache: 写入缓存
  end
  Backend-->>Frontend: K线数据
  Frontend->>Frontend: 渲染图表

  User->>Frontend: 添加 Python 指标
  Frontend->>Backend: POST /api/indicators/calc
  Backend->>Backend: 加载 Python 脚本计算
  Backend-->>Frontend: 指标数据 Record(timestamp, value)
  Frontend->>Frontend: registerIndicator + 渲染（含前端缓存）
```

## 项目结构

```
tradingchart/
├── pyproject.toml                 # uv 项目配置
├── README.md
├── PLAN.md                        # 本文件
├── backend/
│   ├── __init__.py
│   ├── main.py                    # FastAPI 入口，挂载静态文件
│   ├── config.py                  # 配置管理
│   ├── api/
│   │   ├── data.py                # 数据源 API (历史K线、品种搜索)
│   │   ├── indicator.py           # 指标计算 API
│   │   ├── drawing.py             # 绘图数据 CRUD API
│   │   ├── websocket.py           # WebSocket 实时推送
│   │   └── backtest.py            # 预留回测接口
│   ├── datasource/
│   │   ├── base.py                # DataSource 抽象基类（含分页拉取通用实现）
│   │   ├── akshare_ds.py          # AKShare 数据源实现
│   │   ├── binance_ds.py          # Binance 数据源实现（单次1000根分页）
│   │   └── registry.py            # 数据源注册与管理
│   ├── cache/
│   │   └── manager.py             # SQLite 多品种多周期缓存
│   ├── indicator/
│   │   ├── engine.py              # 指标引擎（加载/执行 Python 脚本）
│   │   └── builtin/               # 内置示例指标
│   │       └── double_ma.py
│   └── drawing/
│       └── store.py               # 绘图数据 JSON 文件存储
├── frontend/
│   ├── package.json               # klinecharts, @klinecharts/pro, vite
│   ├── vite.config.ts
│   ├── index.html
│   └── src/
│       ├── main.ts                # 应用入口
│       ├── App.ts                 # KLineChartPro 初始化
│       ├── datafeed.ts            # 自定义 Datafeed 实现
│       ├── indicatorBridge.ts     # Python 指标 → KLineChart 注册桥（含结果缓存）
│       ├── drawingSync.ts         # 绘图数据同步
│       └── api.ts                 # 后端 API 调用封装
├── indicators/                    # 用户自定义指标目录（图表显示用）
│   └── example_double_ma.py       # 示例：双均线指标
├── strategies/                    # 回测策略目录（预留，继承 Backtesting.py Strategy）
│   └── example_ma_cross.py        # 示例：均线交叉策略
└── data/                          # 运行时数据
    ├── tradingchart.db            # SQLite 数据库（K线缓存）
    └── drawings/                  # 绘图数据（每品种一个 JSON 文件）
        ├── BTCUSDT.json
        └── 600519.json
```

## 核心设计

### 1. Python 自定义指标系统

用户在 `indicators/` 目录下编写 Python 脚本，遵循约定接口：

```python
# indicators/example_double_ma.py
from backend.indicator.engine import Indicator

class DoubleMA(Indicator):
    name = "DoubleMA"
    short_name = "双均线"
    params = [5, 20]  # 默认参数: 短期5, 长期20

    # 定义每条线的样式
    figures = [
        {
            "key": "ma_short",
            "title": "MA短: ",
            "type": "line",
            "styles": {
                "color": "#FF6600",
                "size": 1.5,
                "style": "solid",       # solid / dashed / dotted
            }
        },
        {
            "key": "ma_long",
            "title": "MA长: ",
            "type": "line",
            "styles": {
                "color": "#0066FF",
                "size": 2,
                "style": "dashed",
            }
        },
    ]

    def calc(self, kline_data: list[dict], params: list) -> dict[int, dict]:
        """
        kline_data: [{"timestamp":..., "open":..., "high":..., "low":..., "close":..., "volume":...}, ...]
        params: [short_period, long_period]
        Returns: {timestamp: {"ma_short": value, "ma_long": value}, ...}
        """
        short_p, long_p = params[0], params[1]
        result = {}
        closes = [d["close"] for d in kline_data]
        for i, d in enumerate(kline_data):
            val = {}
            if i >= short_p - 1:
                val["ma_short"] = sum(closes[i-short_p+1:i+1]) / short_p
            if i >= long_p - 1:
                val["ma_long"] = sum(closes[i-long_p+1:i+1]) / long_p
            result[d["timestamp"]] = val
        return result
```

**指标样式支持**：
- `color` — 线条/柱状图/圆点颜色
- `size` — 线条粗细
- `style` — `solid` 实线、`dashed` 虚线、`dotted` 点线
- `type` — `line` 线、`circle` 圆点、`bar` 柱状、`rect` 矩形
- `baseValue` — 柱状图的零轴基准（如 MACD 柱）

**后端 API**：
- `GET /api/indicators` — 列出所有可用指标（内置 + 自定义），含 figures/样式元信息
- `POST /api/indicators/calc` — 计算指标，参数：symbol, period, indicator_name, params
- 支持热重载（每次请求重新扫描 indicators/ 目录，importlib.reload）

**前端指标桥 (indicatorBridge.ts)**：
- 从后端获取指标元信息（名称、参数、figures 样式），注册到 KLineChart
- `calc` 函数异步调用后端 API 计算
- 前端指标结果缓存：仅在品种/周期切换、新K线数据、参数变更时才请求后端

```typescript
klinecharts.registerIndicator({
  name: 'DoubleMA',
  shortName: '双均线',
  calcParams: [5, 20],
  figures: [
    { key: 'ma_short', title: 'MA短: ', type: 'line',
      styles: () => ({ color: '#FF6600', size: 1.5, style: 'solid' }) },
    { key: 'ma_long', title: 'MA长: ', type: 'line',
      styles: () => ({ color: '#0066FF', size: 2, style: 'dashed' }) }
  ],
  calc: async (kLineDataList, indicator) => {
    // 检查缓存，未命中时才请求后端
    const cacheKey = `${currentSymbol}_${currentPeriod}_DoubleMA_${indicator.calcParams}`;
    if (indicatorCache.has(cacheKey)) return indicatorCache.get(cacheKey);
    const resp = await fetch('/api/indicators/calc', { ... });
    const data = await resp.json();
    indicatorCache.set(cacheKey, data);
    return data;
  }
});
```

### 2. 数据源与缓存

**数据源抽象基类**（含分页拉取通用实现）：

```python
class DataSource(ABC):
    max_limit: int = 1000  # 单次请求最大数量，子类可覆盖

    @abstractmethod
    async def search_symbols(self, keyword: str) -> list[SymbolInfo]: ...

    @abstractmethod
    async def _fetch_kline_page(self, symbol: str, period: str,
                                 start: int, end: int, limit: int) -> list[KLineData]: ...

    async def get_kline(self, symbol: str, period: str,
                        start: int, end: int) -> list[KLineData]:
        """通用分页拉取实现，子类只需实现 _fetch_kline_page"""
        all_data = []
        current_start = start
        while current_start < end:
            batch = await self._fetch_kline_page(symbol, period, current_start, end, self.max_limit)
            if not batch:
                break
            all_data.extend(batch)
            current_start = batch[-1]["timestamp"] + 1
            if len(batch) < self.max_limit:
                break
        return all_data

    @abstractmethod
    async def subscribe(self, symbol: str, period: str, callback: Callable) -> None: ...

    @abstractmethod
    async def unsubscribe(self, symbol: str, period: str) -> None: ...
```

**SQLite 缓存表设计**：
- `kline_cache`: `(symbol, period, timestamp)` 为联合主键，存储 OHLCV 数据
- `cache_meta`: 记录每个 symbol+period 的缓存时间范围，用于增量更新
- 支持按时间范围查询，缓存未覆盖的部分从数据源拉取后补充

**默认数据源**：
- AKShare（A股、期货等国内市场）
- Binance（加密货币，支持 WebSocket 实时行情，单次上限 1000 根）

### 3. 绘图数据持久化（JSON 文件）

- 存储位置：`data/drawings/{symbol}.json`，每个品种一个独立 JSON 文件
- 数据格式：KLineChart overlay 的完整序列化数据数组
- 人类可读，方便手动编辑和备份
- API：
  - `GET /api/drawings/{symbol}` — 获取某品种的所有绘图
  - `POST /api/drawings/{symbol}` — 保存/更新绘图数据
  - `DELETE /api/drawings/{symbol}/{drawing_id}` — 删除单个绘图
- 前端监听 KLineChart overlay 变更事件，自动同步到后端
- 切换品种时自动加载该品种的绘图数据

### 4. 实时行情

- 前端 `Datafeed.subscribe()` 触发后端 WebSocket 连接
- 后端连接数据源的实时推送（如 Binance WebSocket）
- 通过 FastAPI WebSocket 端点推送给前端
- 支持多品种同时订阅

### 5. 预留回测接口（基于 Backtesting.py）

回测框架选用 **Backtesting.py**（轻量、pandas 输入、与当前架构最契合）。

**指标与策略分离**：
- `indicators/` — 纯指标（负责"看"，图表显示用）
- `strategies/` — 回测策略（负责"做"，继承 Backtesting.py 的 Strategy，可调用指标）

**策略示例**：

```python
# strategies/example_ma_cross.py
from backtesting import Strategy
from backtesting.lib import crossover
from backtesting.test import SMA

class MACross(Strategy):
    short_period = 5
    long_period = 20

    def init(self):
        close = self.data.Close
        self.ma_short = self.I(SMA, close, self.short_period)
        self.ma_long = self.I(SMA, close, self.long_period)

    def next(self):
        if crossover(self.ma_short, self.ma_long):
            self.buy()
        elif crossover(self.ma_long, self.ma_short):
            self.sell()
```

**数据模型**：

```python
class BacktestConfig(BaseModel):
    strategy_name: str              # strategies/ 中的策略名
    symbol: str
    period: str
    start_time: int
    end_time: int
    initial_capital: float = 100000
    commission: float = 0.001
    slippage: float = 0.0
    params: dict = {}               # 策略参数

class Trade(BaseModel):
    timestamp: int
    direction: str                  # "buy" | "sell"
    price: float
    quantity: float
    commission: float

class BacktestResult(BaseModel):
    task_id: str
    status: str                     # "pending" | "running" | "completed" | "failed"
    config: BacktestConfig
    trades: list[Trade] = []
    metrics: dict = {}              # 收益率、最大回撤、夏普比率等
    equity_curve: list[dict] = []   # [{timestamp, equity}, ...]
```

**API 端点（当前返回 501，后续填充逻辑）**：

```python
@router.post("/api/backtest/run")
async def run_backtest(config: BacktestConfig) -> dict:
    raise HTTPException(501, "Backtest not implemented yet")

@router.get("/api/backtest/results/{task_id}")
async def get_result(task_id: str) -> BacktestResult:
    raise HTTPException(501, "Backtest not implemented yet")

@router.get("/api/backtest/results")
async def list_results() -> list[BacktestResult]:
    raise HTTPException(501, "Backtest not implemented yet")

@router.delete("/api/backtest/results/{task_id}")
async def delete_result(task_id: str):
    raise HTTPException(501, "Backtest not implemented yet")
```

**与现有模块衔接**：
- 历史K线数据 → `CacheManager.get_kline()` 转为 pandas DataFrame 后直接传入 Backtesting.py
- 策略中可以复用 indicators/ 中的指标计算逻辑
- Backtesting.py 的 `bt.run()` 返回的 stats 直接映射到 BacktestResult

## 技术栈

- **包管理**: uv (Python), npm (Frontend)
- **后端框架**: FastAPI + uvicorn
- **图表**: KLineChart + @klinecharts/pro
- **前端构建**: Vite
- **数据库**: SQLite (aiosqlite) — K线缓存
- **绘图存储**: JSON 文件 — 每品种独立
- **默认数据源**: AKShare, ccxt (Binance)
- **回测框架**: Backtesting.py（预留，暂不实现）
- **实时通信**: WebSocket (FastAPI native)

## 跨平台注意事项

- 所有文件路径使用 `pathlib.Path`，避免 `\` 和 `/` 问题
- 数据目录使用项目相对路径 `data/`
- 在 `pyproject.toml` 中配置 `[project.scripts]` 入口点，使用 `uv run` 统一启动
- 生产模式下前端构建产物由 FastAPI 提供静态文件服务
- 依赖包均为纯 Python 包，无平台限制

## 关键技术决策

- **指标计算性能**：前端缓存指标结果，仅在品种/周期/参数变更时请求后端计算
- **数据源分页**：基类提供通用分页循环拉取，子类只需配置 `max_limit` 和实现单页请求
- **指标热重载**：每次请求时动态重新加载 Python 脚本，无需重启服务
- **先用 KLineChart Pro**：内置 UI 快速搭建，遇到限制再降级到核心库

## 启动方式

```bash
# 后端
uv run python -m backend.main

# 前端开发
cd frontend && npm run dev

# 生产模式：前端构建后由 FastAPI 提供静态文件服务
cd frontend && npm run build
uv run python -m backend.main  # 自动服务 frontend/dist
```

## 实现步骤

1. 初始化项目：创建 pyproject.toml (uv)、frontend/package.json (vite + klinechart)、项目目录结构
2. 实现后端核心：FastAPI 入口、配置管理、SQLite 数据库初始化
3. 实现数据源系统：抽象基类（含分页）、AKShare 默认数据源、Binance 数据源、数据源注册管理
4. 实现多品种多周期数据缓存：SQLite 缓存表、缓存管理器、增量更新逻辑
5. 实现 Python 自定义指标引擎：指标基类（含样式定义）、动态加载、计算 API、示例指标
6. 实现绘图数据持久化：JSON 文件存储、CRUD API、多品种绘图隔离
7. 实现 WebSocket 实时行情推送：后端 WS 端点、数据源订阅桥接
8. 预留回测接口：定义数据模型、创建占位 API 端点
9. 实现前端应用：KLineChart Pro 初始化、自定义 Datafeed 对接后端 API
10. 实现前端指标桥：Python 指标动态注册到 KLineChart、异步计算调用、前端结果缓存
11. 实现前端绘图同步：overlay 变更监听、自动保存/加载绘图数据
12. 集成联调：前后端联调、数据流验证、指标渲染验证
