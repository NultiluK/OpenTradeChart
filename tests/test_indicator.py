from __future__ import annotations

import pytest
from pathlib import Path
from unittest.mock import patch

from backend.indicator.engine import Indicator, IndicatorEngine


@pytest.fixture
def engine():
    return IndicatorEngine()


def _make_kline(n=30, base_close=100.0):
    return [
        {
            "timestamp": i * 1000,
            "open": base_close + i,
            "high": base_close + 10 + i,
            "low": base_close - 10 + i,
            "close": base_close + i,
            "volume": 1000.0,
        }
        for i in range(n)
    ]


# --- List Indicators ---

def test_list_indicators_has_builtin(engine: IndicatorEngine):
    indicators = engine.list_indicators()
    assert len(indicators) > 0
    names = [i["name"] for i in indicators]
    assert "DoubleMA" in names


def test_list_indicators_structure(engine: IndicatorEngine):
    indicators = engine.list_indicators()
    for ind in indicators:
        assert "name" in ind
        assert "short_name" in ind
        assert "params" in ind
        assert "figures" in ind
        assert "is_overlay" in ind


def test_list_indicators_double_ma_details(engine: IndicatorEngine):
    indicators = engine.list_indicators()
    double_ma = next(i for i in indicators if i["name"] == "DoubleMA")
    assert double_ma["short_name"] == "双均线"
    assert double_ma["params"] == [5, 20]
    assert double_ma["is_overlay"] is True
    assert len(double_ma["figures"]) == 2

    figure_keys = [f["key"] for f in double_ma["figures"]]
    assert "ma_short" in figure_keys
    assert "ma_long" in figure_keys


# --- Calc DoubleMA ---

def test_calc_double_ma(engine: IndicatorEngine):
    kline_data = _make_kline(30)
    result = engine.calc("DoubleMA", kline_data, [5, 20])
    assert isinstance(result, dict)
    assert len(result) == 30

    assert "ma_short" in result[4 * 1000]
    assert "ma_short" not in result[3 * 1000]
    assert "ma_long" in result[19 * 1000]
    assert "ma_long" not in result[18 * 1000]


def test_calc_double_ma_constant_values(engine: IndicatorEngine):
    kline_data = [
        {
            "timestamp": i,
            "open": 10.0,
            "high": 10.0,
            "low": 10.0,
            "close": 10.0,
            "volume": 100.0,
        }
        for i in range(25)
    ]
    result = engine.calc("DoubleMA", kline_data, [5, 20])
    assert result[4]["ma_short"] == pytest.approx(10.0)
    assert result[20]["ma_long"] == pytest.approx(10.0)


def test_calc_double_ma_known_values(engine: IndicatorEngine):
    """Verify MA calculation with known values."""
    kline_data = [
        {"timestamp": i, "open": 0, "high": 0, "low": 0, "close": float(i + 1), "volume": 0}
        for i in range(10)
    ]
    result = engine.calc("DoubleMA", kline_data, [3, 5])

    assert result[2]["ma_short"] == pytest.approx((1 + 2 + 3) / 3)
    assert result[4]["ma_short"] == pytest.approx((3 + 4 + 5) / 3)
    assert result[4]["ma_long"] == pytest.approx((1 + 2 + 3 + 4 + 5) / 5)


def test_calc_double_ma_default_params(engine: IndicatorEngine):
    """Using None params should fall back to class defaults [5, 20]."""
    kline_data = _make_kline(25)
    result = engine.calc("DoubleMA", kline_data, None)
    assert "ma_short" in result[4 * 1000]
    assert "ma_long" in result[19 * 1000]


def test_calc_double_ma_custom_params(engine: IndicatorEngine):
    kline_data = _make_kline(15)
    result = engine.calc("DoubleMA", kline_data, [3, 10])
    assert "ma_short" in result[2 * 1000]
    assert "ma_short" not in result[1 * 1000]
    assert "ma_long" in result[9 * 1000]
    assert "ma_long" not in result[8 * 1000]


# --- Error Handling ---

def test_calc_invalid_indicator_raises(engine: IndicatorEngine):
    with pytest.raises(ValueError, match="not found"):
        engine.calc("NonExistentIndicator", [], None)


# --- Custom Indicators ---

def test_load_custom_indicator(engine: IndicatorEngine, tmp_path):
    custom_code = '''
from backend.indicator.engine import Indicator

class TestCustom(Indicator):
    name = "TestCustom"
    short_name = "Test"
    params = [10]
    figures = [{"key": "val", "title": "Val", "type": "line"}]

    def calc(self, kline_data, params):
        return {d["timestamp"]: {"val": d["close"]} for d in kline_data}
'''
    (tmp_path / "custom_test.py").write_text(custom_code)

    with patch("backend.indicator.engine.INDICATORS_DIR", tmp_path):
        engine.reload_custom()

    names = [i["name"] for i in engine.list_indicators()]
    assert "TestCustom" in names

    kline_data = _make_kline(5)
    result = engine.calc("TestCustom", kline_data, [10])
    assert len(result) == 5


def test_skip_underscore_files(engine: IndicatorEngine, tmp_path):
    custom_code = '''
from backend.indicator.engine import Indicator

class HiddenInd(Indicator):
    name = "HiddenInd"
    def calc(self, kline_data, params):
        return {}
'''
    (tmp_path / "_hidden.py").write_text(custom_code)

    with patch("backend.indicator.engine.INDICATORS_DIR", tmp_path):
        engine.reload_custom()

    names = [i["name"] for i in engine.list_indicators()]
    assert "HiddenInd" not in names


def test_load_from_nonexistent_dir(engine: IndicatorEngine):
    engine._load_from_dir(Path("/nonexistent/dir"))


def test_indicator_without_name_not_registered(engine: IndicatorEngine, tmp_path):
    custom_code = '''
from backend.indicator.engine import Indicator

class NoNameInd(Indicator):
    name = ""
    def calc(self, kline_data, params):
        return {}
'''
    (tmp_path / "noname.py").write_text(custom_code)

    with patch("backend.indicator.engine.INDICATORS_DIR", tmp_path):
        engine.reload_custom()

    names = [i["name"] for i in engine.list_indicators()]
    assert "" not in names


# --- Indicator Base Class ---

def test_indicator_base_raises():
    ind = Indicator()
    with pytest.raises(NotImplementedError):
        ind.calc([], [])
