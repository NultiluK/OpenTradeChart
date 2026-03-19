"""
Example custom indicator: Double Moving Average.
Place .py files in this directory to define your own indicators.
Each file should contain one or more classes inheriting from Indicator.
"""

from backend.indicator.engine import Indicator


class CustomDoubleMA(Indicator):
    name = "CustomDoubleMA"
    short_name = "自定义双均线"
    params = [10, 30]
    is_overlay = True
    figures = [
        {
            "key": "fast_ma",
            "title": "快线: ",
            "type": "line",
            "styles": {"color": "#E91E63", "size": 1.5, "style": "solid"},
        },
        {
            "key": "slow_ma",
            "title": "慢线: ",
            "type": "line",
            "styles": {"color": "#2196F3", "size": 2, "style": "solid"},
        },
    ]

    def calc(self, kline_data: list[dict], params: list) -> dict[int, dict]:
        fast_p = int(params[0]) if len(params) > 0 else 10
        slow_p = int(params[1]) if len(params) > 1 else 30
        closes = [d["close"] for d in kline_data]
        result: dict[int, dict] = {}

        for i, d in enumerate(kline_data):
            val: dict = {}
            if i >= fast_p - 1:
                val["fast_ma"] = sum(closes[i - fast_p + 1 : i + 1]) / fast_p
            if i >= slow_p - 1:
                val["slow_ma"] = sum(closes[i - slow_p + 1 : i + 1]) / slow_p
            result[d["timestamp"]] = val

        return result
