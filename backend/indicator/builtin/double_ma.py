from backend.indicator.engine import Indicator


class DoubleMA(Indicator):
    name = "DoubleMA"
    short_name = "双均线"
    params = [5, 20]
    is_overlay = True
    figures = [
        {
            "key": "ma_short",
            "title": "MA短: ",
            "type": "line",
            "styles": {"color": "#FF6600", "size": 1.5, "style": "solid"},
        },
        {
            "key": "ma_long",
            "title": "MA长: ",
            "type": "line",
            "styles": {"color": "#0066FF", "size": 2, "style": "dashed"},
        },
    ]

    def calc(self, kline_data: list[dict], params: list) -> dict[int, dict]:
        short_p = int(params[0]) if len(params) > 0 else 5
        long_p = int(params[1]) if len(params) > 1 else 20
        closes = [d["close"] for d in kline_data]
        result: dict[int, dict] = {}
        for i, d in enumerate(kline_data):
            val: dict = {}
            if i >= short_p - 1:
                val["ma_short"] = sum(closes[i - short_p + 1 : i + 1]) / short_p
            if i >= long_p - 1:
                val["ma_long"] = sum(closes[i - long_p + 1 : i + 1]) / long_p
            result[d["timestamp"]] = val
        return result
