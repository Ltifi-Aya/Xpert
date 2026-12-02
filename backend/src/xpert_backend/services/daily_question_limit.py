"""Persistent daily question limit for the single local backend instance."""

from __future__ import annotations

import asyncio
import sqlite3
from datetime import date
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from collections.abc import Callable


class QuestionLimitStorageError(Exception):
    """The local daily usage counter could not be read or updated."""


class DailyQuestionLimiter:
    def __init__(
        self,
        limit: int,
        database_path: str | Path | None = None,
        today: Callable[[], date] = date.today,
    ) -> None:
        if limit < 1:
            raise ValueError("The daily question limit must be positive.")
        self._limit = limit
        self._today = today
        default_path = Path(__file__).resolve().parents[3] / ".data" / "assistant-usage.sqlite3"
        self._database_path = Path(database_path) if database_path else default_path
        self._lock = asyncio.Lock()
        try:
            self._database_path.parent.mkdir(parents=True, exist_ok=True)
            with sqlite3.connect(self._database_path, timeout=5) as connection:
                connection.execute(
                    """
                    CREATE TABLE IF NOT EXISTS assistant_question_usage (
                        usage_date TEXT PRIMARY KEY,
                        question_count INTEGER NOT NULL CHECK (question_count >= 0)
                    )
                    """
                )
        except (OSError, sqlite3.Error) as error:
            raise QuestionLimitStorageError(
                "Could not initialize daily question usage storage."
            ) from error

    async def consume(self) -> bool:
        async with self._lock:
            usage_date = self._today().isoformat()
            try:
                with sqlite3.connect(self._database_path, timeout=5) as connection:
                    connection.execute("BEGIN IMMEDIATE")
                    row = connection.execute(
                        "SELECT question_count FROM assistant_question_usage WHERE usage_date = ?",
                        (usage_date,),
                    ).fetchone()
                    if row is not None and row[0] >= self._limit:
                        return False
                    connection.execute(
                        """
                        INSERT INTO assistant_question_usage (usage_date, question_count)
                        VALUES (?, 1)
                        ON CONFLICT(usage_date) DO UPDATE SET
                            question_count = question_count + 1
                        """,
                        (usage_date,),
                    )
                    return True
            except sqlite3.Error as error:
                raise QuestionLimitStorageError("Could not update daily question usage.") from error
