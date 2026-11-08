from __future__ import annotations

from datetime import datetime
import json
import logging
from typing import Any

from livekit.agents import RunContext, function_tool

from reminders import IST_TZ
from tasks import (
    TaskManagerService,
    get_current_ist,
    get_task_service,
    parse_natural_task,
)

logger = logging.getLogger("tools.tasks")


class TaskTools:
    """Agent tools for Jarvis to manage tasks, projects, and productivity intelligence via voice and text."""

    def __init__(
        self,
        service: TaskManagerService | None = None,
        publish_callback=None,
    ) -> None:
        self.service = service or get_task_service()
        self.publish_callback = publish_callback

    @property
    def tools(self) -> list:
        return [
            self.create_task,
            self.list_tasks,
            self.complete_task,
            self.create_project,
            self.get_productivity_overview,
            self.delete_task,
        ]

    async def _broadcast_update(self, action: str, data: Any) -> None:
        """Notify the frontend HUD via LiveKit data channel topic jarvis.tasks."""
        if not self.publish_callback:
            return
        try:
            payload = json.dumps({"type": action, "data": data})
            res = self.publish_callback("jarvis.tasks", payload)
            if hasattr(res, "__await__"):
                await res
        except Exception as exc:
            logger.debug("Could not broadcast task event: %s", exc)

    @function_tool()
    async def create_task(
        self,
        context: RunContext,
        text: str,
        due_date: str = "",
        priority: str = "",
        category: str = "",
        project: str = "",
        subtasks: str = "",
        create_reminder: bool = True,
    ) -> str:
        """Create a new task with deadlines, project, priority, and optional subtasks.

        Use this whenever the user asks:
        - "Jarvis, add a task to finish my Python project by Sunday."
        - "Add a task to pay electricity bill tomorrow at 10 AM priority high"
        - "Create a task write unit tests under project Backend"

        Args:
            text: The task request or description (e.g. 'finish my Python project by Sunday').
            due_date: Optional explicit deadline string or ISO format.
            priority: Optional priority ('Low', 'Medium', 'High', 'Urgent').
            category: Optional category ('Coding', 'Study', 'Work', 'Health', 'Finance', 'Personal', 'General').
            project: Optional project name to file the task under.
            subtasks: Optional comma-separated list of subtasks (e.g. 'write tests, update docs').
            create_reminder: Whether to automatically schedule a synchronized reminder for the deadline (default True).
        """
        combined = f"{text} {due_date}".strip()
        parsed = parse_natural_task(combined)

        final_title = parsed["title"] or text.strip()
        final_due = parsed["due_date"]
        final_priority = priority if priority in ["Low", "Medium", "High", "Urgent"] else parsed["priority"]
        final_category = category if category else parsed["category"]
        final_project = project if project else parsed["project_name"]

        subtasks_list = [st.strip() for st in subtasks.split(",") if st.strip()] if subtasks else None

        task = self.service.create_task(
            title=final_title,
            project_name=final_project,
            category=final_category,
            priority=final_priority,
            due_date=final_due,
            recurring=parsed.get("recurring", "none"),
            subtasks=subtasks_list,
            create_reminder=create_reminder,
        )

        await self._broadcast_update("task_created", task)

        # Spoken confirmation formatting
        deadline_msg = ""
        if task.get("due_date"):
            try:
                dt = datetime.fromisoformat(task["due_date"]).astimezone(IST_TZ)
                deadline_msg = f", due by {dt.strftime('%A, %B %d at %I:%M %p').replace(' 0', ' ')}"
            except Exception:
                deadline_msg = f", due {task['due_date']}"

        proj_msg = f" under project '{task['project_name']}'" if task.get("project_name") else ""
        rem_msg = " A synchronized reminder has been activated." if task.get("reminder_id") else ""

        return f"Task added: '{task['title']}'{proj_msg}{deadline_msg} with {task['priority']} priority.{rem_msg} At your command, sir."

    @function_tool()
    async def list_tasks(
        self,
        context: RunContext,
        view: str = "pending",
        project: str = "",
        category: str = "",
        priority: str = "",
        search: str = "",
    ) -> str:
        """List tasks from the task registry.

        Use this when the user asks:
        - "Show me today's tasks."
        - "What are my overdue tasks?"
        - "Show my pending tasks for this week."
        - "List all tasks under project Python."

        Args:
            view: 'today', 'upcoming', 'overdue', 'completed', 'pending', or 'all'.
            project: Optional project filter name or ID.
            category: Optional category filter.
            priority: Optional priority filter ('Urgent', 'High', 'Medium', 'Low').
            search: Optional keyword search string.
        """
        valid_view = view.lower().strip()
        if valid_view not in ["all", "today", "upcoming", "overdue", "completed", "pending"]:
            valid_view = "pending"

        # Resolve project if named
        proj_id = None
        if project and project.lower() != "all":
            p = self.service.get_project_by_name(project)
            proj_id = p["id"] if p else project

        tasks = self.service.list_tasks(
            view=valid_view,
            project_id=proj_id,
            category=category if category else None,
            priority=priority if priority else None,
            search=search if search else None,
        )

        if not tasks:
            if valid_view == "today":
                return "You have no tasks scheduled for today, sir. Your agenda is clear."
            elif valid_view == "overdue":
                return "Splendid news, sir. You have no overdue tasks."
            return f"No {valid_view} tasks found in your registry, sir."

        lines = []
        for t in tasks[:6]:
            due_part = ""
            if t.get("due_date"):
                try:
                    dt = datetime.fromisoformat(t["due_date"]).astimezone(IST_TZ)
                    due_part = f" [Due: {dt.strftime('%b %d, %I:%M %p')}]"
                except Exception:
                    pass
            proj_part = f" ({t['project_name']})" if t.get("project_name") else ""
            status_part = f" - {t['status'].upper()}" if t["status"] == "completed" else ""
            lines.append(f"- {t['title']}{proj_part} [{t['priority']} priority]{due_part}{status_part}")

        summary = f"You have {len(tasks)} {valid_view} task{'s' if len(tasks) != 1 else ''}:\n" + "\n".join(lines)
        if len(tasks) > 6:
            summary += f"\nand {len(tasks) - 6} more in your Task Manager command center."
        return summary

    @function_tool()
    async def complete_task(
        self,
        context: RunContext,
        task_query: str,
    ) -> str:
        """Mark a task and its subtasks as completed, synchronizing with any linked reminder.

        Use when the user says:
        - "Mark my Python assignment as completed."
        - "Mark task review roadmap as done."
        - "Complete the task call client."

        Args:
            task_query: The task title keyword or task ID to complete.
        """
        target = self._find_target_task(task_query)
        if not target:
            return f"I could not locate an active task matching '{task_query}', sir."

        completed = self.service.complete_task(target["id"])
        if not completed:
            return "I encountered an issue marking that task as completed, sir."

        await self._broadcast_update("task_completed", completed)
        return f"Done, sir. Marked '{completed['title']}' as completed. All associated reminders and subtasks have been resolved."

    @function_tool()
    async def create_project(
        self,
        context: RunContext,
        name: str,
        description: str = "",
        color: str = "#00f0ff",
    ) -> str:
        """Create a new project workspace to organise tasks.

        Use when the user says:
        - "Create a project called Personal Portfolio."
        - "Create project Machine Learning"

        Args:
            name: The project title.
            description: Optional project scope or description.
            color: Optional accent hex color.
        """
        proj = self.service.create_project(name=name, description=description, color=color)
        await self._broadcast_update("project_created", proj)
        return f"Project workspace '{proj['name']}' has been established, sir."

    @function_tool()
    async def get_productivity_overview(
        self,
        context: RunContext,
    ) -> str:
        """Provide a factual productivity briefing, today's metrics, and priority recommendations.

        Use when the user asks:
        - "What should I prioritise today?"
        - "Give me my daily productivity summary."
        - "How is my task progress?"
        """
        insights = self.service.get_productivity_insights()

        active = insights["active_tasks"]
        completed = insights["completed_today"]
        overdue = insights["overdue_count"]
        suggestions = insights["priority_suggestions"]

        briefing = [
            f"Productivity briefing, sir: You currently have {active} active task{'s' if active != 1 else ''}, with {completed} completed today."
        ]

        if overdue > 0:
            briefing.append(f"Attention required: {overdue} task{'s are' if overdue != 1 else ' is'} currently overdue.")

        if suggestions:
            top_rec = suggestions[0]
            briefing.append(f"Primary directive for today: '{top_rec['title']}' ({top_rec['reason']}).")
        else:
            briefing.append("You have no urgent deadlines pending for the immediate hours.")

        return " ".join(briefing)

    @function_tool()
    async def delete_task(
        self,
        context: RunContext,
        task_query: str,
    ) -> str:
        """Delete a task permanently from the registry.

        Use when the user asks:
        - "Delete task call client."
        - "Remove the Python assignment task."

        Args:
            task_query: The task title keyword or ID to delete.
        """
        target = self._find_target_task(task_query)
        if not target:
            return f"I could not find any task matching '{task_query}' to remove, sir."

        success = self.service.delete_task(target["id"])
        if success:
            await self._broadcast_update("task_deleted", {"id": target["id"]})
            return f"Task '{target['title']}' and its associated subtasks have been deleted from your registry, sir."
        return "I was unable to delete that task, sir."

    def _find_target_task(self, query: str) -> dict | None:
        """Find the most relevant active task by ID or keyword."""
        q = (query or "").lower().strip()
        all_tasks = self.service.list_tasks(view="pending")
        if not all_tasks:
            all_tasks = self.service.list_tasks(view="all")

        if not all_tasks:
            return None

        # Check exact ID
        for t in all_tasks:
            if t["id"].lower() == q:
                return t

        # Check title substring
        for t in all_tasks:
            if q in t["title"].lower():
                return t

        return None
