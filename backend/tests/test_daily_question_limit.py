from __future__ import annotations

import asyncio
from datetime import date

from xpert_backend.services.daily_question_limit import DailyQuestionLimiter


def test_daily_limit_persists_between_instances_and_resets_on_new_day(tmp_path) -> None:
    current_day = date(2026, 12, 2)
    database_path = tmp_path / "assistant-usage.sqlite3"
    first_instance = DailyQuestionLimiter(1, database_path, today=lambda: current_day)

    assert asyncio.run(first_instance.consume()) is True

    restarted_instance = DailyQuestionLimiter(1, database_path, today=lambda: current_day)
    assert asyncio.run(restarted_instance.consume()) is False

    next_day_instance = DailyQuestionLimiter(
        1,
        database_path,
        today=lambda: date(2026, 12, 3),
    )
    assert asyncio.run(next_day_instance.consume()) is True
