"""Smart Reminder System for JARVIS.

Handles persistent SQLite storage, natural language time parsing,
APScheduler background execution, IST timezone compliance (Asia/Kolkata),
recurring schedules, snooze mechanics, and duplicate notification suppression.
"""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import json
import logging
import os
import re
import sqlite3
import uuid
from zoneinfo import ZoneInfo

from apscheduler.schedulers.asyncio import AsyncIOScheduler
import dateutil.parser

logger = logging.getLogger("jarvis.reminders")

IST_TZ = ZoneInfo("Asia/Kolkata")


def get_default_db_path() -> str:
    """Return the absolute path to the SQLite reminders database."""
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    data_dir = os.path.join(base_dir, "data")
    os.makedirs(data_dir, exist_ok=True)
    return os.path.join(data_dir, "jarvis.db")


def get_current_ist() -> datetime:
    """Return current datetime localized to IST (Asia/Kolkata)."""
    return datetime.now(IST_TZ)


def init_db(db_path: str | None = None) -> str:
    """Initialize the SQLite database with WAL mode and the reminders table."""
    path = db_path or get_default_db_path()
    os.makedirs(os.path.dirname(path), exist_ok=True)

    with sqlite3.connect(path) as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS reminders (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                remind_at TEXT NOT NULL,
                category TEXT DEFAULT 'General',
                priority TEXT DEFAULT 'Medium',
                recurring TEXT DEFAULT 'none',
                status TEXT DEFAULT 'pending',
                snooze_count INTEGER DEFAULT 0,
                last_notified_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_reminders_remind_at ON reminders(remind_at);"
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);"
        )
        conn.commit()

    return path


def row_to_dict(row: sqlite3.Row | tuple, cursor_description) -> dict:
    """Convert an SQLite row to a Python dictionary."""
    col_names = [col[0] for col in cursor_description]
    return dict(zip(col_names, row))


def calculate_next_recurrence(
    current_dt: datetime, recurring: str, now: datetime
) -> datetime:
    """Calculate the next occurrence of a recurring reminder in IST."""
    recur = recurring.lower().strip()
    candidate = current_dt

    while candidate <= now:
        if recur == "daily":
            candidate = candidate + timedelta(days=1)
        elif recur == "weekdays":
            candidate = candidate + timedelta(days=1)
            while candidate.weekday() >= 5:  # 5 is Saturday, 6 is Sunday
                candidate = candidate + timedelta(days=1)
        elif recur == "weekends":
            candidate = candidate + timedelta(days=1)
            while candidate.weekday() < 5:
                candidate = candidate + timedelta(days=1)
        elif recur == "weekly":
            candidate = candidate + timedelta(weeks=1)
        elif recur == "monthly":
            year = candidate.year + (candidate.month // 12)
            month = (candidate.month % 12) + 1
            day = min(candidate.day, 28)
            candidate = candidate.replace(year=year, month=month, day=day)
        else:
            break

    return candidate


def parse_natural_reminder(
    text: str, base_time: datetime | None = None
) -> tuple[str | None, datetime | None, str, str, str | None]:
    """Parse natural language command into (title, remind_at_dt, recurring, category, error_reason).

    Examples:
      - "call Amma at 7 PM" -> ("Call Amma", <today 19:00 IST>, "none", "Personal", None)
      - "exercise every day at 6 AM" -> ("Exercise", <tomorrow 06:00 IST>, "daily", "Health", None)
      - "pay electricity bill next Monday at 10 AM priority high" -> ("Pay electricity bill", ..., "none", "Finance", None)
    """
    now = base_time or get_current_ist()
    cleaned = text.strip()

    # Detect category from keywords
    category = "General"
    lowered = cleaned.lower()
    if any(
        k in lowered
        for k in ["work", "meeting", "presentation", "report", "project", "deadline", "client"]
    ):
        category = "Work"
    elif any(
        k in lowered
        for k in ["amma", "appa", "mom", "dad", "family", "friend", "home", "call", "birthday", "party"]
    ):
        category = "Personal"
    elif any(
        k in lowered
        for k in ["exercise", "workout", "gym", "medicine", "doctor", "walk", "water", "pill", "run"]
    ):
        category = "Health"
    elif any(
        k in lowered
        for k in ["bill", "rent", "pay", "bank", "credit", "tax", "emi", "salary", "investment"]
    ):
        category = "Finance"

    # Detect recurring
    recurring = "none"
    if re.search(r"\b(every day|daily)\b", lowered):
        recurring = "daily"
    elif re.search(r"\b(every weekday|on weekdays)\b", lowered):
        recurring = "weekdays"
    elif re.search(r"\b(every weekend|on weekends)\b", lowered):
        recurring = "weekends"
    elif re.search(r"\b(every week|weekly)\b", lowered):
        recurring = "weekly"
    elif re.search(r"\b(every month|monthly)\b", lowered):
        recurring = "monthly"

    # Relative time: "in X minutes/hours/days"
    rel_match = re.search(
        r"\bin\s+(\d+)\s*(mins?|minutes?|hours?|hrs?|days?)\b", lowered
    )
    if rel_match:
        amount = int(rel_match.group(1))
        unit = rel_match.group(2)
        if "min" in unit:
            remind_at = now + timedelta(minutes=amount)
        elif "hour" in unit or "hr" in unit:
            remind_at = now + timedelta(hours=amount)
        elif "day" in unit:
            remind_at = now + timedelta(days=amount)
        else:
            remind_at = now + timedelta(minutes=amount)

        # Remove "in X minutes" from title
        title = re.sub(
            r"\bin\s+\d+\s*(mins?|minutes?|hours?|hrs?|days?)\b",
            "",
            cleaned,
            flags=re.IGNORECASE,
        ).strip()
        title = clean_reminder_title(title)
        return title, remind_at, recurring, category, None

    # Time of day extraction (e.g. 7 PM, 7:30 am, 19:00, 6 AM)
    time_match = re.search(
        r"\b(?:at|by)?\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b", lowered
    )
    hour = None
    minute = 0
    day_offset = 0

    if "tomorrow" in lowered:
        day_offset = 1
    elif "today" in lowered:
        day_offset = 0
    elif "day after tomorrow" in lowered:
        day_offset = 2

    # Parse specific target date if available
    remind_at: datetime | None = None
    if time_match and (time_match.group(3) or ":" in time_match.group(0) or "at" in time_match.group(0)):
        raw_hour = int(time_match.group(1))
        raw_min = int(time_match.group(2)) if time_match.group(2) else 0
        meridiem = time_match.group(3)

        if meridiem == "pm" and raw_hour < 12:
            raw_hour += 12
        elif meridiem == "am" and raw_hour == 12:
            raw_hour = 0
        elif not meridiem and raw_hour < 7:  # Assume evening if 1-6 without am/pm
            raw_hour += 12

        hour = raw_hour
        minute = raw_min

        target_date = now.date() + timedelta(days=day_offset)
        candidate = datetime(
            target_date.year,
            target_date.month,
            target_date.day,
            hour,
            minute,
            0,
            tzinfo=IST_TZ,
        )

        # If time is earlier today and user didn't say 'today', shift to tomorrow
        if candidate <= now and day_offset == 0 and "today" not in lowered:
            candidate += timedelta(days=1)

        remind_at = candidate

    # Try fallback dateutil parser if no time extracted
    if not remind_at:
        try:
            # Look for date/time words
            parsed = dateutil.parser.parse(cleaned, fuzzy=True, default=now)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=IST_TZ)
            else:
                parsed = parsed.astimezone(IST_TZ)

            if parsed <= now:
                parsed += timedelta(days=1)
            remind_at = parsed
        except Exception:
            remind_at = None

    if not remind_at:
        return (
            None,
            None,
            recurring,
            category,
            "Could not determine the reminder time. Please specify a time, for example: 'at 7 PM' or 'in 15 minutes'.",
        )

    title = clean_reminder_title(cleaned)
    if not title or len(title) < 2:
        title = "Scheduled Task"

    return title, remind_at, recurring, category, None


def clean_reminder_title(raw_text: str) -> str:
    """Strip common conversational prefixes and time suffixes to yield a clean title."""
    cleaned = raw_text.strip()
    # Strip common leading directives
    cleaned = re.sub(
        r"^(jarvis|hey jarvis|please|can you|could you)\s*,?\s*",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()
    cleaned = re.sub(
        r"^(remind me to|remind me|create a reminder to|create reminder to|set a reminder for|set reminder for|remind)\s+",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()

    # Strip time tails like "at 7 PM", "tomorrow at 6 AM", "every day at 6 AM"
    cleaned = re.sub(
        r"\b(at|by)\s+\d{1,2}(:\d{2})?\s*(am|pm)?\b.*$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()
    cleaned = re.sub(
        r"\b(every day|daily|every weekday|weekly|monthly)\b.*$",
        "",
        cleaned,
        flags=re.IGNORECASE,
    ).strip()
    cleaned = re.sub(r"\b(today|tomorrow|tonight)\b.*$", "", cleaned, flags=re.IGNORECASE).strip()

    cleaned = cleaned.rstrip(",. ")
    if cleaned:
        cleaned = cleaned[0].upper() + cleaned[1:]
    return cleaned


class ReminderService:
    """Manages the lifecycle, persistence, and scheduling of smart reminders."""

    def __init__(
        self,
        db_path: str | None = None,
        on_trigger_callback=None,
    ) -> None:
        self.db_path = init_db(db_path)
        self.on_trigger_callback = on_trigger_callback
        self.scheduler = AsyncIOScheduler(timezone=IST_TZ)
        self._is_running = False

    def start(self) -> None:
        """Start the reminder scheduler."""
        if self._is_running:
            return

        self.scheduler.add_job(
            self._check_due_reminders,
            "interval",
            seconds=5,
            id="jarvis_reminders_check_job",
            replace_existing=True,
        )
        self.scheduler.start()
        self._is_running = True
        logger.info("ReminderService started with IST timezone (Asia/Kolkata).")

    def stop(self) -> None:
        """Stop the reminder scheduler gracefully."""
        if self._is_running:
            self.scheduler.shutdown(wait=False)
            self._is_running = False
            logger.info("ReminderService stopped.")

    def create(
        self,
        title: str,
        remind_at: datetime,
        description: str = "",
        category: str = "General",
        priority: str = "Medium",
        recurring: str = "none",
    ) -> dict:
        """Persist a new reminder into SQLite."""
        reminder_id = f"rem_{uuid.uuid4().hex[:10]}"
        now_str = get_current_ist().isoformat()
        remind_str = remind_at.astimezone(IST_TZ).isoformat()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO reminders (
                    id, title, description, remind_at, category, priority,
                    recurring, status, snooze_count, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?);
                """,
                (
                    reminder_id,
                    title.strip(),
                    description.strip(),
                    remind_str,
                    category,
                    priority,
                    recurring.lower(),
                    now_str,
                    now_str,
                ),
            )
            conn.commit()

        return self.get_by_id(reminder_id)

    def get(self, reminder_id: str) -> dict | None:
        """Alias for get_by_id for standard dictionary-like access."""
        return self.get_by_id(reminder_id)

    def get_by_id(self, reminder_id: str) -> dict | None:
        """Retrieve a reminder by its unique identifier."""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("SELECT * FROM reminders WHERE id = ?;", (reminder_id,))
            row = cursor.fetchone()
            if not row:
                return None
            return row_to_dict(row, cursor.description)

    def list_reminders(
        self,
        view: str = "all",
        category: str | None = None,
        priority: str | None = None,
        search: str | None = None,
    ) -> list[dict]:
        """Query reminders with optional view filters (all, today, upcoming, overdue, completed)."""
        now = get_current_ist()
        now_str = now.isoformat()
        today_start = datetime(now.year, now.month, now.day, 0, 0, 0, tzinfo=IST_TZ).isoformat()
        today_end = datetime(now.year, now.month, now.day, 23, 59, 59, tzinfo=IST_TZ).isoformat()

        query = "SELECT * FROM reminders WHERE 1=1"
        params: list[object] = []

        if view == "today":
            query += " AND status != 'completed' AND remind_at >= ? AND remind_at <= ?"
            params.extend([today_start, today_end])
        elif view == "upcoming":
            query += " AND status != 'completed' AND remind_at > ?"
            params.append(now_str)
        elif view == "overdue":
            query += " AND status != 'completed' AND remind_at < ?"
            params.append(now_str)
        elif view == "completed":
            query += " AND status = 'completed'"
        elif view == "pending":
            query += " AND status IN ('pending', 'snoozed')"

        if category and category.lower() != "all":
            query += " AND LOWER(category) = LOWER(?)"
            params.append(category)

        if priority and priority.lower() != "all":
            query += " AND LOWER(priority) = LOWER(?)"
            params.append(priority)

        if search:
            query += " AND (title LIKE ? OR description LIKE ?)"
            term = f"%{search.strip()}%"
            params.extend([term, term])

        query += " ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, remind_at ASC;"

        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute(query, params)
            rows = cursor.fetchall()
            return [row_to_dict(r, cursor.description) for r in rows]

    def snooze(self, reminder_id: str, minutes: int = 10) -> dict | None:
        """Snooze a reminder by the specified number of minutes from now."""
        reminder = self.get_by_id(reminder_id)
        if not reminder:
            return None

        now = get_current_ist()
        new_remind_at = (now + timedelta(minutes=minutes)).isoformat()
        now_str = now.isoformat()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                UPDATE reminders
                SET remind_at = ?, status = 'snoozed', snooze_count = snooze_count + 1, updated_at = ?
                WHERE id = ?;
                """,
                (new_remind_at, now_str, reminder_id),
            )
            conn.commit()

        return self.get_by_id(reminder_id)

    def complete(self, reminder_id: str) -> dict | None:
        """Mark a reminder as completed. If recurring, automatically schedule the next occurrence."""
        reminder = self.get_by_id(reminder_id)
        if not reminder:
            return None

        now = get_current_ist()
        now_str = now.isoformat()
        recurring = reminder.get("recurring", "none")

        with sqlite3.connect(self.db_path) as conn:
            if recurring and recurring != "none":
                # Advance to next recurrence
                current_remind_dt = datetime.fromisoformat(reminder["remind_at"])
                next_dt = calculate_next_recurrence(current_remind_dt, recurring, now)
                conn.execute(
                    """
                    UPDATE reminders
                    SET remind_at = ?, status = 'pending', snooze_count = 0, last_notified_at = NULL, updated_at = ?
                    WHERE id = ?;
                    """,
                    (next_dt.isoformat(), now_str, reminder_id),
                )
            else:
                conn.execute(
                    """
                    UPDATE reminders
                    SET status = 'completed', updated_at = ?
                    WHERE id = ?;
                    """,
                    (now_str, reminder_id),
                )
            conn.commit()

        return self.get_by_id(reminder_id)

    def delete(self, reminder_id: str) -> bool:
        """Delete a reminder from the database."""
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute("DELETE FROM reminders WHERE id = ?;", (reminder_id,))
            conn.commit()
            return cursor.rowcount > 0

    async def _check_due_reminders(self) -> None:
        """Poll SQLite for any due or missed reminders and trigger notifications."""
        now = get_current_ist()
        now_str = now.isoformat()

        # Find any pending/snoozed reminder where remind_at <= now and not notified recently
        query = """
            SELECT * FROM reminders
            WHERE status IN ('pending', 'snoozed')
              AND remind_at <= ?
              AND (last_notified_at IS NULL OR last_notified_at < datetime(?, '-60 seconds'));
        """

        due_reminders: list[dict] = []
        with sqlite3.connect(self.db_path) as conn:
            cursor = conn.cursor()
            cursor.execute(query, (now_str, now_str))
            rows = cursor.fetchall()
            due_reminders = [row_to_dict(r, cursor.description) for r in rows]

            # Mark them as notified so duplicate notifications are suppressed
            if due_reminders:
                ids = [r["id"] for r in due_reminders]
                conn.executemany(
                    "UPDATE reminders SET last_notified_at = ?, updated_at = ? WHERE id = ?;",
                    [(now_str, now_str, rid) for rid in ids],
                )
                conn.commit()

        for rem in due_reminders:
            logger.info("Triggering reminder: %s (ID: %s)", rem["title"], rem["id"])
            if self.on_trigger_callback:
                try:
                    res = self.on_trigger_callback(rem)
                    if asyncio.iscoroutine(res):
                        await res
                except Exception as exc:
                    logger.error("Error executing reminder trigger callback: %s", exc)


# Singleton instance
_service: ReminderService | None = None


def get_reminder_service() -> ReminderService:
    """Return the global ReminderService singleton instance."""
    global _service
    if _service is None:
        _service = ReminderService()
    return _service
