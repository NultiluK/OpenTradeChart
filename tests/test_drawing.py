from __future__ import annotations

import json
import pytest
from unittest.mock import patch

import backend.drawing.store as store


@pytest.fixture
def drawings_dir(tmp_path):
    with patch.object(store, "DRAWINGS_DIR", tmp_path):
        yield tmp_path


# --- Basic CRUD ---

def test_save_and_load(drawings_dir):
    drawings = [{"id": "d1", "name": "trendline", "points": []}]
    store.save_drawings("BTCUSDT", drawings)

    loaded = store.load_drawings("BTCUSDT")
    assert len(loaded) == 1
    assert loaded[0]["id"] == "d1"
    assert loaded[0]["name"] == "trendline"


def test_load_nonexistent_returns_empty(drawings_dir):
    loaded = store.load_drawings("NOSUCHSYMBOL")
    assert loaded == []


def test_save_overwrite(drawings_dir):
    store.save_drawings("BTCUSDT", [{"id": "d1", "name": "old"}])
    store.save_drawings("BTCUSDT", [{"id": "d2", "name": "new"}])

    loaded = store.load_drawings("BTCUSDT")
    assert len(loaded) == 1
    assert loaded[0]["id"] == "d2"


def test_save_empty_list(drawings_dir):
    store.save_drawings("BTCUSDT", [{"id": "d1", "name": "line"}])
    store.save_drawings("BTCUSDT", [])

    loaded = store.load_drawings("BTCUSDT")
    assert loaded == []


# --- Delete ---

def test_delete_drawing(drawings_dir):
    drawings = [
        {"id": "d1", "name": "line1"},
        {"id": "d2", "name": "line2"},
    ]
    store.save_drawings("BTCUSDT", drawings)

    assert store.delete_drawing("BTCUSDT", "d1") is True

    remaining = store.load_drawings("BTCUSDT")
    assert len(remaining) == 1
    assert remaining[0]["id"] == "d2"


def test_delete_drawing_not_found(drawings_dir):
    drawings = [{"id": "d1", "name": "line1"}]
    store.save_drawings("BTCUSDT", drawings)

    assert store.delete_drawing("BTCUSDT", "d999") is False

    remaining = store.load_drawings("BTCUSDT")
    assert len(remaining) == 1


def test_delete_from_nonexistent_symbol(drawings_dir):
    assert store.delete_drawing("NOSYM", "d1") is False


def test_delete_last_drawing(drawings_dir):
    store.save_drawings("BTCUSDT", [{"id": "d1", "name": "line"}])
    assert store.delete_drawing("BTCUSDT", "d1") is True

    loaded = store.load_drawings("BTCUSDT")
    assert loaded == []


# --- Symbol path handling ---

def test_symbol_with_slash(drawings_dir):
    drawings = [{"id": "d1", "name": "line"}]
    store.save_drawings("BTC/USDT", drawings)

    loaded = store.load_drawings("BTC/USDT")
    assert len(loaded) == 1
    assert loaded[0]["id"] == "d1"

    files = list(drawings_dir.glob("*.json"))
    assert len(files) == 1
    assert "BTC_USDT" in files[0].name


def test_symbol_with_backslash(drawings_dir):
    drawings = [{"id": "d1", "name": "line"}]
    store.save_drawings("BTC\\USDT", drawings)

    loaded = store.load_drawings("BTC\\USDT")
    assert len(loaded) == 1


# --- Isolation ---

def test_multiple_symbols_isolated(drawings_dir):
    store.save_drawings("BTCUSDT", [{"id": "b1", "name": "btc_line"}])
    store.save_drawings("ETHUSDT", [{"id": "e1", "name": "eth_line"}])

    btc = store.load_drawings("BTCUSDT")
    eth = store.load_drawings("ETHUSDT")

    assert len(btc) == 1
    assert btc[0]["id"] == "b1"
    assert len(eth) == 1
    assert eth[0]["id"] == "e1"


# --- list_symbols_with_drawings ---

def test_list_symbols_empty(drawings_dir):
    result = store.list_symbols_with_drawings()
    assert result == []


def test_list_symbols_with_drawings(drawings_dir):
    store.save_drawings("BTCUSDT", [{"id": "d1", "name": "line"}])
    store.save_drawings("ETHUSDT", [{"id": "d2", "name": "line"}])

    result = store.list_symbols_with_drawings()
    assert len(result) == 2
    assert "BTCUSDT" in result or any("BTC" in s for s in result)


# --- Corrupt data handling ---

def test_load_corrupt_json(drawings_dir):
    path = drawings_dir / "CORRUPT.json"
    path.write_text("not valid json", encoding="utf-8")

    loaded = store.load_drawings("CORRUPT")
    assert loaded == []


def test_load_non_list_json(drawings_dir):
    path = drawings_dir / "NOTLIST.json"
    path.write_text('{"key": "value"}', encoding="utf-8")

    loaded = store.load_drawings("NOTLIST")
    assert loaded == []


# --- UTF-8 content ---

def test_unicode_drawing_data(drawings_dir):
    drawings = [{"id": "d1", "name": "趋势线", "label": "中文标注"}]
    store.save_drawings("BTCUSDT", drawings)

    loaded = store.load_drawings("BTCUSDT")
    assert loaded[0]["name"] == "趋势线"
    assert loaded[0]["label"] == "中文标注"
