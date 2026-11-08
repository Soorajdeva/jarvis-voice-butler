from __future__ import annotations

from datetime import datetime
import json
import logging
from typing import Any

from livekit.agents import RunContext, function_tool

from reminders import (
    IST_TZ,
    ReminderService,
    get_current_ist,
    get_reminder_service,
    parse_natural_reminder,
)

logger = logging.getLogger("tools.reminders")


class ReminderTools:
    """Agent tools for Jarvis to manage smart reminders via voice and text commands."""

    def __init__(
        self,
        service: ReminderService | None = None,
        publish_callback=None,
    ) -> None:
        self.service = service or get_reminder_service()
        self.publish_callback = publish_callback

    @property
    def tools(self) -> list:
        return [
            self.create_reminder,
            self.list_reminders,
            self.snooze_reminder,
            self.complete_reminder,
            self.delete_reminder,
        ]

    async def _broadcast_update(self, action: str, data: Any) -> None:
        """Notify the frontend HUD via LiveKit data channel topic jarvis.reminders."""
        if not self.publish_callback:
            return
        try:
            payload = json.dumps({"type": action, "data": data})
            res = self.publish_callback("jarvis.reminders", payload)
            if hasattr(res, "__await__"):
                await res
        except Exception as exc:
            logger.debug("Could not broadcast reminder event: %s", exc)

    @function_tool()
    async def create_reminder(
        self,
        context: RunContext,
        text: str,
        remind_time: str = "",
        recurring: str = "none",
        category: str = "General",
        priority: str = "Medium",
    ) -> str:
        """Create a new smart reminder for the user.

        Use this whenever the user asks to be reminded of something, such as:
        - "Remind me to call Amma at 7 PM"
        - "Remind me to exercise every day at 6 AM"
        - "Set a reminder for my project meeting tomorrow at 3 PM priority high"
        - "Remind me to pay electricity bill in 20 minutes"

        Args:
            text: The reminder request description or title.
            remind_time: Optional explicit ISO or natural time if extracted separately.
            recurring: Optional recurrence: 'none', 'daily', 'weekdays', 'weekends', 'weekly', 'monthly'.
            category: Optional category: 'General', 'Work', 'Personal', 'Health', 'Finance'.
            priority: Optional priority level: 'Low', 'Medium', 'High', 'Urgent'.
        """
        combined_text = f"{text} {remind_time}".strip()
        parsed_title, remind_at, detected_recur, detected_cat, err = parse_natural_reminder(
            combined_text
        )

        if err or not remind_at:
            return (
                f"I understood that you would like a reminder, but {err or 'I could not determine the time'}. "
                "At what date or time should I schedule it, sir?"
            )

        title = parsed_title or text.strip()
        final_recurring = recurring if recurring != "none" else detected_recur
        final_category = category if category != "General" else detected_cat

        reminder = self.service.create(
            title=title,
            remind_at=remind_at,
            category=final_category,
            priority=priority,
            recurring=final_recurring,
        )

        await self._broadcast_update("reminder_created", reminder)

        # Format spoken confirmation in IST
        time_str = remind_at.strftime("%I:%M %p on %A, %B %d").replace(" 0", " ")
        recur_text = f", repeating {final_recurring}" if final_recurring != "none" else ""
        return f"Reminder confirmed: '{title}' is scheduled for {time_str} in the {final_category} category{recur_text}, sir."

    @function_tool()
    async def list_reminders(
        self,
        context: RunContext,
        view: str = "pending",
        category: str = "",
        search: str = "",
    ) -> str:
        """List the user's reminders from persistent storage.

        Use this when the user asks:
        - "Show my reminders"
        - "What are my reminders for today?"
        - "Do I have any pending reminders?"
        - "Show upcoming tasks"

        Args:
            view: The filter view: 'today', 'upcoming', 'pending', 'overdue', 'completed', or 'all'.
            category: Optional category filter: 'Work', 'Personal', 'Health', 'Finance', 'General'.
            search: Optional keyword search string.
        """
        valid_view = view.lower().strip()
        if valid_view not in ["all", "today", "upcoming", "overdue", "completed", "pending"]:
            valid_view = "pending"

        reminders = self.service.list_reminders(
            view=valid_view,
            category=category if category else None,
            search=search if search else None,
        )

        if not reminders:
            if valid_view == "today":
                return "You have no reminders scheduled for today, sir. Your schedule is clear."
            elif valid_view == "overdue":
                return "You have no overdue reminders, sir."
            return f"You currently have no {valid_view} reminders recorded in the system, sir."

        lines = []
        for r in reminders[:7]:  # Limit spoken summary to 7 items to keep voice concise
            dt = datetime.fromisoformat(r["remind_at"]).astimezone(IST_TZ)
            time_part = dt.strftime("%I:%M %p").lstrip("0")
            date_part = dt.strftime("%b %d")
            status = r["status"]
            lines.append(f"- {r['title']} ({r['category']}, {r['priority']} priority) at {time_part} on {date_part} [{status}]")

        summary = f"You have {len(reminders)} {valid_view} reminder{'s' if len(reminders) != 1 else ''}:\n" + "\n".join(lines)
        if len(reminders) > 7:
            summary += f"\nand {len(reminders) - 7} more in your command center panel."
        return summary

    @function_tool()
    async def snooze_reminder(
        self,
        context: RunContext,
        reminder_query: str = "next",
        minutes: int = 10,
    ) -> str:
        """Snooze an existing or upcoming reminder by a given number of minutes.

        Use when the user asks:
        - "Snooze my next reminder by 10 minutes"
        - "Snooze reminder for call Amma"
        - "Snooze that for 15 minutes"

        Args:
            reminder_query: The reminder title keyword, ID, or 'next' for the nearest due reminder.
            minutes: Number of minutes to snooze (e.g. 5, 10, 15, 30, 60). Default is 10.
        """
        target = self._find_target_reminder(reminder_query)
        if not target:
            return f"I could not locate an active reminder matching '{reminder_query}', sir."

        snoozed = self.service.snooze(target["id"], minutes=minutes)
        if not snoozed:
            return "I encountered an error while attempting to snooze that reminder, sir."

        await self._broadcast_update("reminder_snoozed", snoozed)
        return f"Very good, sir. I have snoozed '{snoozed['title']}' for {minutes} minutes."

    @function_tool()
    async def complete_reminder(
        self,
        context: RunContext,
        reminder_query: str = "next",
    ) -> str:
        """Mark an active reminder as completed.

        Use when the user says:
        - "Mark my reminder as done"
        - "Complete the call Amma reminder"
        - "I have finished that task"

        Args:
            reminder_query: The reminder title keyword, ID, or 'next' for the nearest due reminder.
        """
        target = self._find_target_reminder(reminder_query)
        if not target:
            return f"I could not locate an active reminder matching '{reminder_query}', sir."

        updated = self.service.complete(target["id"])
        await self._broadcast_update("reminder_completed", updated)

        if updated and updated.get("recurring") != "none":
            next_dt = datetime.fromisoformat(updated["remind_at"]).astimezone(IST_TZ)
            time_part = next_dt.strftime("%I:%M %p on %A, %B %d").replace(" 0", " ")
            return f"Done, sir. Marked '{updated['title']}' as completed. As it is recurring ({updated['recurring']}), the next occurrence is scheduled for {time_part}."

        return f"Completed, sir. '{target['title']}' has been marked as finished."

    @function_tool()
    async def delete_reminder(
        self,
        context: RunContext,
        reminder_query: str,
    ) -> str:
        """Delete a reminder permanently from storage.

        Use when the user says:
        - "Delete my reminder to call Amma"
        - "Remove the exercise reminder"

        Args:
            reminder_query: The reminder title keyword or ID to delete.
        """
        target = self._find_target_reminder(reminder_query)
        if not target:
            return f"I could not find any reminder matching '{reminder_query}' to remove, sir."

        success = self.service.delete(target["id"])
        if success:
            await self._broadcast_update("reminder_deleted", {"id": target["id"]})
            return f"Reminder '{target['title']}' has been removed from your schedule, sir."
        return "I was unable to delete that reminder, sir."

    def _find_target_reminder(self, query: str) -> dict | None:
        """Find the most relevant reminder by ID, 'next', or keyword."""
        q = (query or "").lower().strip()
        pending = self.service.list_reminders(view="pending")
        if not pending:
            return None

        if q in ["next", "current", "latest", ""]:
            return pending[0]

        # Exact ID match
        for r in pending:
            if r["id"].lower() == q:
                return r

        # Keyword match in title
        for r in pending:
            if q in r["title"].lower():
                return r

        return None
