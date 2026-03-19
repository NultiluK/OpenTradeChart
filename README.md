# OpenTradeChart - 本地 TradingView

基于 Python (FastAPI) + KLineChart Pro 的本地交易图表应用。

## 特性

- **KLineChart Pro** 图表：K线、技术指标、画线工具
- **Python 自定义指标**：在 `indicators/` 目录编写 Python 脚本即可
- **多数据源**：内置 Binance (加密货币) + AKShare (A股)，可扩展
- **多品种多周期缓存**：SQLite 本地缓存，避免重复请求
- **绘图数据持久化**：每品种独立 JSON 文件，可手动编辑备份
- **实时行情**：WebSocket 推送
- **回测预留**：基于 Backtesting.py 的接口已就绪
- **跨平台**：Windows / Linux 均可运行

## 快速开始

### 安装依赖

```bash
# Python 依赖
uv sync

# 前端依赖
cd frontend && npm install
```

### 开发模式

```bash
# 启动后端 (端口 8000)
uv run python -m backend.main

# 启动前端 (端口 3000, 自动代理到后端)
cd frontend && npm run dev
```

访问 http://localhost:3000

### 生产模式

```bash
cd frontend && npm run build
uv run python -m backend.main
```

访问 http://localhost:8000

## 自定义指标

在 `indicators/` 目录下创建 `.py` 文件：

```python
from backend.indicator.engine import Indicator

class MyIndicator(Indicator):
    name = "MyIndicator"
    short_name = "我的指标"
    params = [14]
    figures = [
        {
            "key": "value",
            "title": "值: ",
            "type": "line",
            "styles": {"color": "#FF6600", "size": 1.5, "style": "solid"},
        }
    ]

    def calc(self, kline_data, params):
        period = int(params[0])
        result = {}
        for i, d in enumerate(kline_data):
            if i >= period - 1:
                # your calculation here
                result[d["timestamp"]] = {"value": ...}
        return result
```

保存文件后，点击图表上的 "Python 指标" 按钮即可使用（热重载，无需重启）。

## 项目结构

```
opentradechart/
├── backend/           # Python 后端
├── frontend/          # 前端 (Vite + KLineChart Pro)
├── indicators/        # 用户自定义指标
├── strategies/        # 回测策略 (预留)
└── data/              # 运行时数据 (缓存 + 绘图)
```
