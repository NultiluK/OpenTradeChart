"""布林带指标 (Bollinger Bands)"""

from backend.indicator.engine import Indicator


class BollingerBands(Indicator):
    name = "PyBOLL"
    short_name = "布林带"
    params = [20, 2]
    is_overlay = True
    figures = [
        {
            "key": "mid",
            "title": "MID: ",
            "type": "line",
            "styles": {"color": "#FFD54F", "size": 1, "style": "solid"},
        },
        {
            "key": "upper",
            "title": "UP: ",
            "type": "line",
            "styles": {"color": "#EF5350", "size": 1, "style": "dashed"},
        },
        {
            "key": "lower",
            "title": "DN: ",
            "type": "line",
            "styles": {"color": "#26A69A", "size": 1, "style": "dashed"},
        },
    ]

    def calc(self, kline_data: list[dict], params: list) -> dict[int, dict]:
        period = int(params[0]) if len(params) > 0 else 20
        mult = float(params[1]) if len(params) > 1 else 2.0
        closes = [d["close"] for d in kline_data]
        result: dict[int, dict] = {}

        for i, d in enumerate(kline_data):
            val: dict = {}
            if i >= period - 1:
                window = closes[i - period + 1 : i + 1]
                mid = sum(window) / period
                variance = sum((x - mid) ** 2 for x in window) / period
                std = variance ** 0.5
                val["mid"] = round(mid, 6)
                val["upper"] = round(mid + mult * std, 6)
                val["lower"] = round(mid - mult * std, 6)
            result[d["timestamp"]] = val

        return result
