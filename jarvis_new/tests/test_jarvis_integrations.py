import os
import sys
import unittest
import tempfile
from datetime import datetime, timedelta

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from reminders import IST_TZ, ReminderService, get_current_ist, parse_natural_reminder
from tasks import TaskManagerService, parse_natural_task


class TestJarvisIntegrations(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.temp_dir.name, "test_jarvis.db")
        self.reminder_service = ReminderService(db_path=self.db_path)
        self.task_service = TaskManagerService(
            db_path=self.db_path, reminder_service=self.reminder_service
        )

    def tearDown(self):
        try:
            self.temp_dir.cleanup()
        except Exception:
            pass

    def test_natural_language_parsers(self):
        # 1. Reminders parser
        title, remind_at, recurring, category, error = parse_natural_reminder(
            "remind me to call Mom at 7 PM tomorrow"
        )
        self.assertIsNone(error)
        self.assertEqual(title.lower(), "call mom")
        self.assertIsNotNone(remind_at)

        # 2. Task parser
        parsed_task = parse_natural_task("add a task to submit tax return by Sunday with priority high")
        self.assertIn("submit tax return", parsed_task["title"].lower())
        self.assertEqual(parsed_task["priority"], "High")
        self.assertIsNotNone(parsed_task["due_date"])

    def test_task_crud_and_subtasks(self):
        # Create Project
        proj = self.task_service.create_project(
            name="JARVIS Upgrade",
            description="Autonomous features",
            color="#00f0ff",
        )
        self.assertIsNotNone(proj)
        self.assertEqual(proj["name"], "JARVIS Upgrade")

        # Create Task with Project and Subtasks
        due = get_current_ist() + timedelta(days=2)
        task = self.task_service.create_task(
            title="Deploy Neural Core",
            project_id=proj["id"],
            priority="Urgent",
            due_date=due,
            subtasks=["Check dependencies", "Run unit tests", "Deploy to cloud"],
            create_reminder=True,
        )
        self.assertIsNotNone(task)
        self.assertEqual(task["title"], "Deploy Neural Core")
        self.assertEqual(task["priority"], "Urgent")
        self.assertEqual(len(task["subtasks"]), 3)
        self.assertIsNotNone(task["reminder_id"])

        # Check reminder was created and linked
        linked_rem = self.reminder_service.get(task["reminder_id"])
        self.assertIsNotNone(linked_rem)
        self.assertEqual(linked_rem["priority"], "Urgent")

        # Toggle subtask
        sub1 = task["subtasks"][0]
        toggled = self.task_service.toggle_subtask(sub1["id"])
        self.assertTrue(toggled["is_completed"])

        updated_task = self.task_service.get_task(task["id"])
        self.assertEqual(updated_task["subtasks_completed"], 1)
        self.assertEqual(updated_task["progress_pct"], 33)

        # Complete entire task
        completed_task = self.task_service.complete_task(task["id"])
        self.assertEqual(completed_task["status"], "completed")
        self.assertEqual(completed_task["progress_pct"], 100)

        # Check that linked reminder was marked completed to prevent duplicate alarm
        linked_rem_after = self.reminder_service.get(task["reminder_id"])
        self.assertEqual(linked_rem_after["status"], "completed")

    def test_productivity_stats(self):
        # Create 2 tasks
        t1 = self.task_service.create_task(title="Task Alpha", priority="High")
        t2 = self.task_service.create_task(title="Task Beta", priority="Medium")
        self.task_service.complete_task(t1["id"])

        stats = self.task_service.get_productivity_insights()
        self.assertEqual(stats["total_tasks"], 2)
        self.assertEqual(stats["active_tasks"], 1)
        self.assertEqual(stats["completed_today"], 1)
        self.assertGreaterEqual(stats["completion_rate_pct"], 50)


if __name__ == "__main__":
    unittest.main()
