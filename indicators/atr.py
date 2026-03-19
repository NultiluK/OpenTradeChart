"""ATR 指标 (Average True Range)"""

from backend.indicator.engine import Indicator


class ATR(Indicator):
    name = "PyATR"
    short_name = "ATR"
    params = [14]
    is_overlay = False
    figures = [
        {
            "key": "atr",
            "title": "ATR: ",
            "type": "line",
            "styles": {"color": "#AB47BC", "size": 1.5, "style": "solid"},
        },
    ]

    def calc(self, kline_data: list[dict], params: list) -> dict[int, dict]:
        period = int(params[0]) if len(params) > 0 else 14
        result: dict[int, dict] = {}
        tr_list: list[float] = []

        for i, d in enumerate(kline_data):
            high = d["high"]
            low = d["low"]
            if i == 0:
                tr = high - low
            else:
                prev_close = kline_data[i - 1]["close"]
                tr = max(high - low, abs(high - prev_close), abs(low - prev_close))

            tr_list.append(tr)
            val: dict = {}
            if i >= period - 1:
                if i == period - 1:
                    val["atr"] = round(sum(tr_list[-period:]) / period, 6)
                else:
                    prev_atr = result[kline_data[i - 1]["timestamp"]].get("atr")
                    if prev_atr is not None:
                        val["atr"] = round((prev_atr * (period - 1) + tr) / period, 6)
            result[d["timestamp"]] = val

        return result
