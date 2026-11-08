"""JARVIS Task Manager Core Engine.

Handles SQLite persistence, projects, subtasks, recurrence,
IST timezone compliance (Asia/Kolkata), natural language task parsing,
synchronization with the Smart Reminder System, and productivity intelligence.
"""

from __future__ import annotations

from datetime import datetime, timedelta
import json
import logging
import os
import re
import sqlite3
import uuid
from zoneinfo import ZoneInfo

import dateutil.parser

from reminders import (
    IST_TZ,
    ReminderService,
    get_current_ist,
    get_default_db_path,
    get_reminder_service,
    parse_natural_reminder,
    row_to_dict,
)

logger = logging.getLogger("jarvis.tasks")


def init_tasks_db(db_path: str | None = None) -> str:
    """Initialize projects, tasks, and subtasks tables, and migrate reminders if needed."""
    path = db_path or get_default_db_path()
    os.makedirs(os.path.dirname(path), exist_ok=True)

    with sqlite3.connect(path) as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        conn.execute("PRAGMA foreign_keys = ON;")

        # Projects Table
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS projects (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL UNIQUE,
                description TEXT DEFAULT '',
                color TEXT DEFAULT '#00f0ff',
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )

        # Tasks Table
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS tasks (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                description TEXT DEFAULT '',
                project_id TEXT,
                category TEXT DEFAULT 'General',
                priority TEXT DEFAULT 'Medium',
                status TEXT DEFAULT 'pending',
                due_date TEXT,
                reminder_id TEXT,
                recurring TEXT DEFAULT 'none',
                is_archived INTEGER DEFAULT 0,
                completed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
            );
            """
        )

        # Subtasks Table
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS subtasks (
                id TEXT PRIMARY KEY,
                task_id TEXT NOT NULL,
                title TEXT NOT NULL,
                is_completed INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
            );
            """
        )

        # Check and migrate reminders table to add task_id column if missing
        cur = conn.cursor()
        cur.execute("PRAGMA table_info(reminders);")
        columns = [col[1] for col in cur.fetchall()]
        if "task_id" not in columns:
            try:
                conn.execute("ALTER TABLE reminders ADD COLUMN task_id TEXT;")
            except Exception as e:
                logger.debug("Could not alter reminders table: %s", e)

        # Create Indices
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_tasks_is_archived ON tasks(is_archived);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_subtasks_task_id ON subtasks(task_id);")
        conn.commit()

    return path


def parse_natural_task(
    text: str, base_time: datetime | None = None
) -> dict:
    """Parse natural language command into structured task attributes.

    Examples:
      - "finish my Python project by Sunday" ->
          title: "Finish my Python project", due_date: <Sunday 23:59 IST>, project: "Python", category: "Coding"
      - "review budget report tomorrow at 3 PM priority urgent" ->
          title: "Review budget report", priority: "Urgent", due_date: <tomorrow 15:00 IST>, category: "Finance"
    """
    now = base_time or get_current_ist()
    cleaned = text.strip()

    # Detect Priority
    priority = "Medium"
    lowered = cleaned.lower()
    if "priority urgent" in lowered or "urgent priority" in lowered or "urgently" in lowered:
        priority = "Urgent"
    elif "priority high" in lowered or "high priority" in lowered:
        priority = "High"
    elif "priority low" in lowered or "low priority" in lowered:
        priority = "Low"

    # Detect Category
    category = "General"
    if any(k in lowered for k in ["code", "python", "bug", "repo", "github", "react", "frontend", "backend", "deploy"]):
        category = "Coding"
    elif any(k in lowered for k in ["study", "exam", "reading", "course", "assignment", "homework", "learn"]):
        category = "Study"
    elif any(k in lowered for k in ["work", "meeting", "client", "report", "presentation", "roadmap"]):
        category = "Work"
    elif any(k in lowered for k in ["gym", "workout", "exercise", "doctor", "health", "diet", "medicine"]):
        category = "Health"
    elif any(k in lowered for k in ["bill", "tax", "budget", "finance", "pay", "bank", "investment"]):
        category = "Finance"
    elif any(k in lowered for k in ["call", "family", "groceries", "home", "mom", "dad", "personal"]):
        category = "Personal"

    # Detect Project keyword: "under project X", "in project X", "project called X", or "project: X"
    project_name = None
    proj_match = re.search(
        r"\b(?:under project|in project|project called|project:)\s+([a-zA-Z0-9_\-]+(?:\s+[a-zA-Z0-9_\-]+)*?)(?=\s+(?:by|at|due|priority|with|$))",
        cleaned,
        re.IGNORECASE,
    )
    if proj_match:
        project_name = proj_match.group(1).strip()
    elif "python" in lowered and not re.search(r"\b(?:python project)\b", lowered):
        project_name = "Python"

    # Detect Recurrence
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

    # Extract Due Date via natural date phrases (by Sunday, by tomorrow, by 7 PM, etc.)
    due_date: datetime | None = None
    time_chunk_match = re.search(r"\b(?:by|due|before|on)\s+([a-zA-Z0-9:\s]+?)(?=\s+(?:priority|under|project|$))", cleaned, re.IGNORECASE)
    if time_chunk_match:
        raw_time_str = time_chunk_match.group(1).strip()
        try:
            parsed = dateutil.parser.parse(raw_time_str, fuzzy=True, default=now)
            if parsed.tzinfo is None:
                parsed = parsed.replace(tzinfo=IST_TZ)
            else:
                parsed = parsed.astimezone(IST_TZ)

            # If no explicit hour was passed, default to end of day (23:59:00 IST)
            if ":" not in raw_time_str and "pm" not in raw_time_str.lower() and "am" not in raw_time_str.lower():
                parsed = parsed.replace(hour=23, minute=59, second=0)

            if parsed <= now and "today" not in raw_time_str.lower():
                # If parsed day is earlier or past today, push forward
                if parsed.date() < now.date():
                    parsed += timedelta(days=7)

            due_date = parsed
        except Exception:
            due_date = None

    # Fallback: check with reminder natural parser
    if not due_date:
        _, rem_dt, _, _, _ = parse_natural_reminder(cleaned, base_time=now)
        due_date = rem_dt

    # Clean title
    title = cleaned
    title = re.sub(r"^(jarvis|hey jarvis|please|can you|could you)\s*,?\s*", "", title, flags=re.IGNORECASE).strip()
    title = re.sub(r"^(add a task to|add task to|create a task to|create task to|add task|create task|task to|task)\s+", "", title, flags=re.IGNORECASE).strip()
    title = re.sub(r"\b(?:priority\s+(?:low|medium|high|urgent))\b", "", title, flags=re.IGNORECASE).strip()
    title = re.sub(r"\b(?:by|due|before)\s+[a-zA-Z0-9:\s]+$", "", title, flags=re.IGNORECASE).strip()
    title = re.sub(r"\b(?:under project|in project|project)\s+[a-zA-Z0-9_\-]+", "", title, flags=re.IGNORECASE).strip()
    title = title.strip(" .,")
    if title:
        title = title[0].upper() + title[1:]
    else:
        title = "New Task"

    return {
        "title": title,
        "due_date": due_date,
        "priority": priority,
        "category": category,
        "project_name": project_name,
        "recurring": recurring,
    }


class TaskManagerService:
    """Manages tasks, projects, subtasks, and reminder linkage."""

    def __init__(self, db_path: str | None = None, reminder_service: ReminderService | None = None) -> None:
        self.db_path = init_tasks_db(db_path)
        self.reminder_service = reminder_service or get_reminder_service()

    # ---------------- PROJECTS ----------------
    def create_project(self, name: str, description: str = "", color: str = "#00f0ff") -> dict:
        """Create or return an existing project by name."""
        name_clean = name.strip()
        existing = self.get_project_by_name(name_clean)
        if existing:
            return existing

        proj_id = f"proj_{uuid.uuid4().hex[:8]}"
        now_str = get_current_ist().isoformat()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO projects (id, name, description, color, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?);
                """,
                (proj_id, name_clean, description.strip(), color, now_str, now_str),
            )
            conn.commit()

        return self.get_project(proj_id) or {}

    def get_project(self, project_id: str) -> dict | None:
        """Get project details with task count & completion progress."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM projects WHERE id = ?;", (project_id,))
            row = cur.fetchone()
            if not row:
                return None
            proj = row_to_dict(row, cur.description)

            # Compute stats
            cur.execute(
                "SELECT COUNT(*) FROM tasks WHERE project_id = ? AND is_archived = 0;",
                (project_id,),
            )
            total_tasks = cur.fetchone()[0]
            cur.execute(
                "SELECT COUNT(*) FROM tasks WHERE project_id = ? AND status = 'completed' AND is_archived = 0;",
                (project_id,),
            )
            completed_tasks = cur.fetchone()[0]

            proj["total_tasks"] = total_tasks
            proj["completed_tasks"] = completed_tasks
            proj["progress_pct"] = (
                round((completed_tasks / total_tasks) * 100) if total_tasks > 0 else 0
            )
            return proj

    def get_project_by_name(self, name: str) -> dict | None:
        """Find project by case-insensitive name."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM projects WHERE LOWER(name) = LOWER(?);", (name.strip(),))
            row = cur.fetchone()
            if not row:
                return None
            return self.get_project(row[0])

    def list_projects(self) -> list[dict]:
        """List all projects with completion progress."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT id FROM projects ORDER BY name ASC;")
            ids = [r[0] for r in cur.fetchall()]

        projects = []
        for pid in ids:
            p = self.get_project(pid)
            if p:
                projects.append(p)
        return projects

    def delete_project(self, project_id: str) -> bool:
        """Delete project (unlinks tasks via ON DELETE SET NULL)."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM projects WHERE id = ?;", (project_id,))
            conn.commit()
            return cur.rowcount > 0

    # ---------------- TASKS ----------------
    def create_task(
        self,
        title: str,
        description: str = "",
        project_id: str | None = None,
        project_name: str | None = None,
        category: str = "General",
        priority: str = "Medium",
        due_date: datetime | str | None = None,
        recurring: str = "none",
        subtasks: list[str] | None = None,
        create_reminder: bool = True,
        reminder_time: datetime | str | None = None,
    ) -> dict:
        """Create a new task with optional subtasks and linked reminder."""
        task_id = f"task_{uuid.uuid4().hex[:10]}"
        now = get_current_ist()
        now_str = now.isoformat()

        # Resolve or create project
        final_project_id = project_id
        if not final_project_id and project_name:
            proj = self.create_project(project_name)
            final_project_id = proj.get("id")

        # Format due date in IST
        due_date_str: str | None = None
        due_dt: datetime | None = None
        if isinstance(due_date, datetime):
            due_dt = due_date.astimezone(IST_TZ)
            due_date_str = due_dt.isoformat()
        elif isinstance(due_date, str) and due_date.strip():
            try:
                parsed = dateutil.parser.parse(due_date)
                if parsed.tzinfo is None:
                    parsed = parsed.replace(tzinfo=IST_TZ)
                else:
                    parsed = parsed.astimezone(IST_TZ)
                due_dt = parsed
                due_date_str = parsed.isoformat()
            except Exception:
                due_date_str = due_date.strip()

        # Create linked reminder if requested and due date is set
        reminder_id = None
        if create_reminder and (due_dt or reminder_time):
            remind_at_dt = due_dt
            if reminder_time:
                if isinstance(reminder_time, datetime):
                    remind_at_dt = reminder_time.astimezone(IST_TZ)
                elif isinstance(reminder_time, str):
                    try:
                        p = dateutil.parser.parse(reminder_time)
                        remind_at_dt = p.replace(tzinfo=IST_TZ) if p.tzinfo is None else p.astimezone(IST_TZ)
                    except Exception:
                        pass

            if remind_at_dt and remind_at_dt > now:
                try:
                    rem = self.reminder_service.create(
                        title=f"Task Deadline: {title.strip()}",
                        remind_at=remind_at_dt,
                        description=f"Task: {description.strip()}" if description else "Scheduled task deadline",
                        category=category,
                        priority=priority,
                        recurring=recurring,
                    )
                    reminder_id = rem.get("id")
                    # Link task_id in reminders table
                    with sqlite3.connect(self.db_path) as conn:
                        conn.execute("UPDATE reminders SET task_id = ? WHERE id = ?;", (task_id, reminder_id))
                        conn.commit()
                except Exception as exc:
                    logger.debug("Failed creating linked reminder for task: %s", exc)

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO tasks (
                    id, title, description, project_id, category, priority,
                    status, due_date, reminder_id, recurring, is_archived,
                    created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, ?, ?);
                """,
                (
                    task_id,
                    title.strip(),
                    description.strip(),
                    final_project_id,
                    category,
                    priority,
                    due_date_str,
                    reminder_id,
                    recurring.lower(),
                    now_str,
                    now_str,
                ),
            )
            conn.commit()

        # Add Subtasks
        if subtasks:
            for st in subtasks:
                if st and st.strip():
                    self.add_subtask(task_id, st.strip())

        return self.get_task(task_id) or {}

    def get_task(self, task_id: str) -> dict | None:
        """Retrieve task details, including project information and subtasks."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute(
                """
                SELECT t.*, p.name as project_name, p.color as project_color
                FROM tasks t
                LEFT JOIN projects p ON t.project_id = p.id
                WHERE t.id = ?;
                """,
                (task_id,),
            )
            row = cur.fetchone()
            if not row:
                return None
            task = row_to_dict(row, cur.description)

            # Fetch subtasks
            cur.execute(
                "SELECT * FROM subtasks WHERE task_id = ? ORDER BY created_at ASC;",
                (task_id,),
            )
            st_rows = cur.fetchall()
            subtasks = [row_to_dict(r, cur.description) for r in st_rows]
            task["subtasks"] = subtasks

            total_st = len(subtasks)
            completed_st = sum(1 for st in subtasks if st.get("is_completed"))
            task["subtasks_count"] = total_st
            task["subtasks_completed"] = completed_st
            task["progress_pct"] = (
                100 if task["status"] == "completed" else
                (round((completed_st / total_st) * 100) if total_st > 0 else 0)
            )

            # Overdue check
            task["is_overdue"] = False
            if task.get("due_date") and task["status"] != "completed":
                try:
                    dt = datetime.fromisoformat(task["due_date"])
                    if dt.tzinfo is None:
                        dt = dt.replace(tzinfo=IST_TZ)
                    task["is_overdue"] = dt < get_current_ist()
                except Exception:
                    pass

            return task

    def list_tasks(
        self,
        view: str = "all",
        project_id: str | None = None,
        category: str | None = None,
        priority: str | None = None,
        search: str | None = None,
        is_archived: bool = False,
        sort_by: str = "due_date",
        sort_order: str = "asc",
    ) -> list[dict]:
        """Query tasks with views: all, today, upcoming, overdue, completed, pending."""
        now = get_current_ist()
        now_str = now.isoformat()
        today_start = datetime(now.year, now.month, now.day, 0, 0, 0, tzinfo=IST_TZ).isoformat()
        today_end = datetime(now.year, now.month, now.day, 23, 59, 59, tzinfo=IST_TZ).isoformat()

        query = "SELECT id FROM tasks WHERE is_archived = ?"
        params: list[object] = [1 if is_archived else 0]

        if view == "today":
            query += " AND status != 'completed' AND due_date IS NOT NULL AND due_date >= ? AND due_date <= ?"
            params.extend([today_start, today_end])
        elif view == "upcoming":
            query += " AND status != 'completed' AND due_date IS NOT NULL AND due_date > ?"
            params.append(now_str)
        elif view == "overdue":
            query += " AND status != 'completed' AND due_date IS NOT NULL AND due_date < ?"
            params.append(now_str)
        elif view == "completed":
            query += " AND status = 'completed'"
        elif view == "pending":
            query += " AND status IN ('pending', 'in_progress')"

        if project_id and project_id != "all":
            query += " AND project_id = ?"
            params.append(project_id)

        if category and category.lower() != "all":
            query += " AND LOWER(category) = LOWER(?)"
            params.append(category)

        if priority and priority.lower() != "all":
            query += " AND LOWER(priority) = LOWER(?)"
            params.append(priority)

        if search and search.strip():
            query += " AND (title LIKE ? OR description LIKE ?)"
            term = f"%{search.strip()}%"
            params.extend([term, term])

        # Sorting
        order_col = "due_date"
        if sort_by == "priority":
            order_col = """
                CASE priority
                    WHEN 'Urgent' THEN 1
                    WHEN 'High' THEN 2
                    WHEN 'Medium' THEN 3
                    WHEN 'Low' THEN 4
                    ELSE 5
                END
            """
        elif sort_by == "title":
            order_col = "title"
        elif sort_by == "created_at":
            order_col = "created_at"

        dir_str = "DESC" if sort_order.lower() == "desc" else "ASC"
        query += f" ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, {order_col} {dir_str};"

        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute(query, params)
            task_ids = [r[0] for r in cur.fetchall()]

        return [self.get_task(tid) for tid in task_ids if tid]

    def update_task(self, task_id: str, **kwargs) -> dict | None:
        """Update fields of an existing task."""
        existing = self.get_task(task_id)
        if not existing:
            return None

        allowed = [
            "title", "description", "project_id", "category", "priority",
            "status", "due_date", "reminder_id", "recurring", "is_archived", "completed_at"
        ]
        updates = []
        params = []
        now_str = get_current_ist().isoformat()

        for key, val in kwargs.items():
            if key in allowed and val is not None:
                updates.append(f"{key} = ?")
                params.append(val)

        if not updates:
            return existing

        updates.append("updated_at = ?")
        params.append(now_str)
        params.append(task_id)

        sql = f"UPDATE tasks SET {', '.join(updates)} WHERE id = ?;"
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(sql, params)
            conn.commit()

        return self.get_task(task_id)

    def complete_task(self, task_id: str) -> dict | None:
        """Mark task as completed, mark subtasks done, and resolve linked reminders."""
        task = self.get_task(task_id)
        if not task:
            return None

        now = get_current_ist()
        now_str = now.isoformat()
        recurring = task.get("recurring", "none")

        with sqlite3.connect(self.db_path) as conn:
            # 1. Complete all subtasks
            conn.execute("UPDATE subtasks SET is_completed = 1, updated_at = ? WHERE task_id = ?;", (now_str, task_id))

            # 2. Update task completion status
            conn.execute(
                """
                UPDATE tasks
                SET status = 'completed', completed_at = ?, updated_at = ?
                WHERE id = ?;
                """,
                (now_str, now_str, task_id),
            )
            conn.commit()

        # 3. Synchronize with linked reminder (mark reminder completed so duplicate alert doesn't fire)
        if task.get("reminder_id"):
            try:
                self.reminder_service.complete(task["reminder_id"])
            except Exception as e:
                logger.debug("Could not complete linked reminder: %s", e)

        # 4. If recurring, spawn or advance next occurrence
        if recurring and recurring != "none" and task.get("due_date"):
            try:
                current_due = datetime.fromisoformat(task["due_date"])
                if current_due.tzinfo is None:
                    current_due = current_due.replace(tzinfo=IST_TZ)

                # Next occurrence calculation
                if recurring == "daily":
                    next_due = current_due + timedelta(days=1)
                elif recurring == "weekdays":
                    next_due = current_due + timedelta(days=1)
                    while next_due.weekday() >= 5:
                        next_due += timedelta(days=1)
                elif recurring == "weekly":
                    next_due = current_due + timedelta(weeks=1)
                elif recurring == "monthly":
                    year = current_due.year + (current_due.month // 12)
                    month = (current_due.month % 12) + 1
                    day = min(current_due.day, 28)
                    next_due = current_due.replace(year=year, month=month, day=day)
                else:
                    next_due = current_due + timedelta(days=1)

                # Create next recurring task iteration
                self.create_task(
                    title=task["title"],
                    description=task.get("description", ""),
                    project_id=task.get("project_id"),
                    category=task.get("category", "General"),
                    priority=task.get("priority", "Medium"),
                    due_date=next_due,
                    recurring=recurring,
                    subtasks=[st["title"] for st in task.get("subtasks", [])],
                    create_reminder=True,
                )
            except Exception as exc:
                logger.debug("Failed spawning next recurring task: %s", exc)

        return self.get_task(task_id)

    def archive_task(self, task_id: str, is_archived: bool = True) -> dict | None:
        """Archive or unarchive a task."""
        return self.update_task(task_id, is_archived=1 if is_archived else 0)

    def delete_task(self, task_id: str) -> bool:
        """Delete task, subtasks, and unlink reminders."""
        task = self.get_task(task_id)
        if not task:
            return False

        # If has linked reminder, delete it
        if task.get("reminder_id"):
            try:
                self.reminder_service.delete(task["reminder_id"])
            except Exception:
                pass

        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM tasks WHERE id = ?;", (task_id,))
            conn.commit()
            return cur.rowcount > 0

    # ---------------- SUBTASKS ----------------
    def add_subtask(self, task_id: str, title: str) -> dict | None:
        """Add subtask to existing task."""
        st_id = f"sub_{uuid.uuid4().hex[:8]}"
        now_str = get_current_ist().isoformat()
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO subtasks (id, task_id, title, is_completed, created_at, updated_at)
                VALUES (?, ?, ?, 0, ?, ?);
                """,
                (st_id, task_id, title.strip(), now_str, now_str),
            )
            conn.commit()

        return self.get_subtask(st_id)

    def get_subtask(self, subtask_id: str) -> dict | None:
        """Retrieve subtask record."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM subtasks WHERE id = ?;", (subtask_id,))
            row = cur.fetchone()
            if not row:
                return None
            return row_to_dict(row, cur.description)

    def toggle_subtask(self, subtask_id: str, is_completed: bool | None = None) -> dict | None:
        """Toggle or set subtask completion status."""
        st = self.get_subtask(subtask_id)
        if not st:
            return None

        new_status = 1 if (is_completed if is_completed is not None else not st["is_completed"]) else 0
        now_str = get_current_ist().isoformat()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "UPDATE subtasks SET is_completed = ?, updated_at = ? WHERE id = ?;",
                (new_status, now_str, subtask_id),
            )
            conn.commit()

        return self.get_subtask(subtask_id)

    def delete_subtask(self, subtask_id: str) -> bool:
        """Delete subtask."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM subtasks WHERE id = ?;", (subtask_id,))
            conn.commit()
            return cur.rowcount > 0

    # ---------------- PRODUCTIVITY INTELLIGENCE ----------------
    def get_productivity_insights(self) -> dict:
        """Compute factual task metrics, daily/weekly stats, and priority recommendations."""
        now = get_current_ist()
        now_str = now.isoformat()
        today_start = datetime(now.year, now.month, now.day, 0, 0, 0, tzinfo=IST_TZ).isoformat()
        week_ago_str = (now - timedelta(days=7)).isoformat()

        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()

            # Active / Pending
            cur.execute("SELECT COUNT(*) FROM tasks WHERE is_archived = 0 AND status IN ('pending', 'in_progress');")
            active_count = cur.fetchone()[0]

            # Completed Today
            cur.execute(
                "SELECT COUNT(*) FROM tasks WHERE is_archived = 0 AND status = 'completed' AND completed_at >= ?;",
                (today_start,),
            )
            completed_today = cur.fetchone()[0]

            # Completed Past 7 Days
            cur.execute(
                "SELECT COUNT(*) FROM tasks WHERE is_archived = 0 AND status = 'completed' AND completed_at >= ?;",
                (week_ago_str,),
            )
            completed_past_week = cur.fetchone()[0]

            # Overdue Tasks
            cur.execute(
                "SELECT COUNT(*) FROM tasks WHERE is_archived = 0 AND status != 'completed' AND due_date IS NOT NULL AND due_date < ?;",
                (now_str,),
            )
            overdue_count = cur.fetchone()[0]

            # Total Tasks tracked
            cur.execute("SELECT COUNT(*) FROM tasks WHERE is_archived = 0;")
            total_tasks = cur.fetchone()[0]

        completion_rate = (
            round((completed_today / (active_count + completed_today)) * 100)
            if (active_count + completed_today) > 0 else 100
        )

        # Priority Recommendations: urgent tasks + overdue tasks + today's deadlines
        overdue_tasks = self.list_tasks(view="overdue")
        today_tasks = self.list_tasks(view="today")
        urgent_tasks = [t for t in self.list_tasks(view="pending") if t.get("priority") == "Urgent"]

        # Combined unique recommendations
        seen = set()
        priority_suggestions = []
        for t in overdue_tasks + urgent_tasks + today_tasks:
            if t["id"] not in seen and t["status"] != "completed":
                seen.add(t["id"])
                priority_suggestions.append({
                    "id": t["id"],
                    "title": t["title"],
                    "priority": t["priority"],
                    "due_date": t["due_date"],
                    "project_name": t.get("project_name"),
                    "reason": (
                        "Overdue deadline" if t["is_overdue"] else
                        ("Urgent priority" if t["priority"] == "Urgent" else "Due today")
                    ),
                })

        return {
            "active_tasks": active_count,
            "completed_today": completed_today,
            "completed_past_week": completed_past_week,
            "overdue_count": overdue_count,
            "total_tasks": total_tasks,
            "completion_rate_pct": completion_rate,
            "priority_suggestions": priority_suggestions[:5],
            "projects_summary": self.list_projects(),
        }


# Global singleton instance
_task_service: TaskManagerService | None = None


def get_task_service() -> TaskManagerService:
    """Return the global TaskManagerService singleton."""
    global _task_service
    if _task_service is None:
        _task_service = TaskManagerService()
    return _task_service
