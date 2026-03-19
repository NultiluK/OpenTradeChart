from __future__ import annotations

import aiosqlite

from backend.config import DB_PATH


_CREATE_SQL = """
CREATE TABLE IF NOT EXISTS kline_cache (
    symbol   TEXT    NOT NULL,
    period   TEXT    NOT NULL,
    timestamp INTEGER NOT NULL,
    open     REAL    NOT NULL,
    high     REAL    NOT NULL,
    low      REAL    NOT NULL,
    close    REAL    NOT NULL,
    volume   REAL    NOT NULL,
    turnover REAL    NOT NULL DEFAULT 0,
    PRIMARY KEY (symbol, period, timestamp)
);

CREATE TABLE IF NOT EXISTS cache_meta (
    symbol     TEXT NOT NULL,
    period     TEXT NOT NULL,
    earliest   INTEGER,
    latest     INTEGER,
    updated_at INTEGER,
    PRIMARY KEY (symbol, period)
);

CREATE INDEX IF NOT EXISTS idx_kline_ts
    ON kline_cache (symbol, period, timestamp);
"""


class CacheManager:
    def __init__(self) -> None:
        self._db_path = str(DB_PATH)

    async def init_db(self) -> None:
        async with aiosqlite.connect(self._db_path) as db:
            await db.executescript(_CREATE_SQL)
            await db.commit()

    async def get_kline(
        self, symbol: str, period: str, start: int, end: int
    ) -> list[dict]:
        async with aiosqlite.connect(self._db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT * FROM kline_cache "
                "WHERE symbol = ? AND period = ? AND timestamp >= ? AND timestamp <= ? "
                "ORDER BY timestamp ASC",
                (symbol, period, start, end),
            )
            rows = await cursor.fetchall()
            return [dict(r) for r in rows]

    async def get_cached_range(
        self, symbol: str, period: str
    ) -> tuple[int | None, int | None]:
        async with aiosqlite.connect(self._db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT earliest, latest FROM cache_meta WHERE symbol = ? AND period = ?",
                (symbol, period),
            )
            row = await cursor.fetchone()
            if row:
                return row["earliest"], row["latest"]
            return None, None

    async def save_kline(
        self, symbol: str, period: str, data: list[dict]
    ) -> None:
        if not data:
            return
        async with aiosqlite.connect(self._db_path) as db:
            await db.executemany(
                "INSERT OR REPLACE INTO kline_cache "
                "(symbol, period, timestamp, open, high, low, close, volume, turnover) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                [
                    (
                        symbol,
                        period,
                        d["timestamp"],
                        d["open"],
                        d["high"],
                        d["low"],
                        d["close"],
                        d["volume"],
                        d.get("turnover", 0),
                    )
                    for d in data
                ],
            )
            timestamps = [d["timestamp"] for d in data]
            earliest, latest = min(timestamps), max(timestamps)
            await db.execute(
                "INSERT INTO cache_meta (symbol, period, earliest, latest, updated_at) "
                "VALUES (?, ?, ?, ?, strftime('%s','now')) "
                "ON CONFLICT(symbol, period) DO UPDATE SET "
                "earliest = MIN(cache_meta.earliest, excluded.earliest), "
                "latest = MAX(cache_meta.latest, excluded.latest), "
                "updated_at = strftime('%s','now')",
                (symbol, period, earliest, latest),
            )
            await db.commit()

    async def get_all_cached_symbols(self) -> list[dict]:
        async with aiosqlite.connect(self._db_path) as db:
            db.row_factory = aiosqlite.Row
            cursor = await db.execute(
                "SELECT symbol, period, earliest, latest FROM cache_meta ORDER BY symbol"
            )
            rows = await cursor.fetchall()
            return [dict(r) for r in rows]
