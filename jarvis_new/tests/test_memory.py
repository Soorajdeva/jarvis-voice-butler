from __future__ import annotations

import os
import sys
import tempfile
import unittest

# Add src to path
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "src"))

from memory import (
    MemoryService,
    detect_sensitivity,
)


class TestJarvisMemorySystem(unittest.TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.db_path = os.path.join(self.temp_dir.name, "test_memory.db")
        self.memory_service = MemoryService(db_path=self.db_path)

    def tearDown(self):
        try:
            self.temp_dir.cleanup()
        except Exception:
            pass

    def test_memory_crud_and_deduplication(self):
        # 1. Create a preference memory
        mem1 = self.memory_service.remember(
            key="coding_style",
            content="Always use TypeScript and functional patterns.",
            category="Preference",
            permanence="permanent",
            importance="High",
        )
        self.assertIsNotNone(mem1)
        self.assertEqual(mem1["key"], "coding_style")
        self.assertEqual(mem1["category"], "Preference")

        # 2. Store updated preference with same key -> should update, NOT create duplicate
        mem2 = self.memory_service.remember(
            key="coding_style",
            content="Prefers TypeScript with strict types and early returns.",
            category="Preference",
        )
        self.assertEqual(mem1["id"], mem2["id"])
        self.assertIn("early returns", mem2["content"])

        # Check total count is still 1
        all_mems = self.memory_service.list_memories()
        self.assertEqual(len(all_mems), 1)

    def test_sensitivity_detection(self):
        # 1. Automatic password detection
        self.assertTrue(detect_sensitivity("My secret password is CorrectHorse123", "account"))
        self.assertTrue(detect_sensitivity("account: password=test1234", "login"))
        self.assertTrue(detect_sensitivity("card: 4111 2222 3333 4444", "credit_card"))

        # 2. Storing sensitive data automatically flags is_sensitive
        mem = self.memory_service.remember(
            key="server_root_password",
            content="Root password for the backup node is AlphaOmega!#99",
        )
        self.assertTrue(mem["is_sensitive"])
        self.assertEqual(mem["category"], "Sensitive")

    def test_relevance_retrieval(self):
        # Store diverse memories
        self.memory_service.remember(
            key="favorite_drink",
            content="Drinks pour-over Ethiopian black coffee every morning.",
            category="Preference",
            importance="High",
        )
        self.memory_service.remember(
            key="favorite_editor",
            content="Uses Neovim and VS Code with solarized dark.",
            category="Technical",
            importance="Medium",
        )
        self.memory_service.remember(
            key="sister_birthday",
            content="Sister Priya's birthday is celebrated on July 14th.",
            category="Personal",
            importance="Critical",
        )

        # Query beverage
        results = self.memory_service.retrieve_relevant_memories("what beverage do I have in the morning?")
        self.assertTrue(len(results) >= 1)
        self.assertEqual(results[0]["key"], "favorite_drink")
        self.assertGreaterEqual(results[0]["access_count"], 1)

        # Query birthday
        bday_results = self.memory_service.retrieve_relevant_memories("when is Priya's birthday?")
        self.assertTrue(len(bday_results) >= 1)
        self.assertEqual(bday_results[0]["key"], "sister_birthday")

    def test_conversation_persistence(self):
        # Create persistent session
        conv = self.memory_service.create_conversation(
            title="Project Architecture Discussion",
            topic="Autonomous AI",
        )
        self.assertIsNotNone(conv)
        self.assertEqual(conv["title"], "Project Architecture Discussion")

        # Add multi-turn messages
        msg1 = self.memory_service.add_message(
            conversation_id=conv["id"],
            role="user",
            content="Jarvis, what is the status of our neural memory core?",
        )
        self.assertEqual(msg1["role"], "user")

        msg2 = self.memory_service.add_message(
            conversation_id=conv["id"],
            role="assistant",
            content="Online and fully operational, Sir.",
        )
        self.assertEqual(msg2["role"], "assistant")

        # Verify conversation retrieved with messages
        detailed = self.memory_service.get_conversation(conv["id"], include_messages=True)
        self.assertIsNotNone(detailed)
        self.assertEqual(len(detailed["messages"]), 2)

        # Summarize conversation
        summary = self.memory_service.summarize_conversation(conv["id"])
        self.assertIn("2 messages", summary)

        # Search messages
        search_hits = self.memory_service.search_conversation_messages("neural memory")
        self.assertEqual(len(search_hits), 1)
        self.assertIn("status of our neural memory core", search_hits[0]["content"])

    def test_backup_and_restore(self):
        # Create sample data
        self.memory_service.remember("test_key", "Test content payload")
        conv = self.memory_service.create_conversation("Backup Test")
        self.memory_service.add_message(conv["id"], "user", "Message for backup")

        # Generate backup
        backup = self.memory_service.create_backup()
        self.assertEqual(backup["memories_count"], 1)
        self.assertEqual(backup["conversations_count"], 1)

        # Create a fresh database and restore into it
        fresh_db = os.path.join(self.temp_dir.name, "restored.db")
        fresh_service = MemoryService(db_path=fresh_db)
        self.assertEqual(len(fresh_service.list_memories()), 0)

        res = fresh_service.restore_backup(backup, merge_mode="replace")
        self.assertEqual(res["status"], "success")
        self.assertEqual(res["restored_memories"], 1)
        self.assertEqual(res["restored_conversations"], 1)

        # Check restored data
        restored_mems = fresh_service.list_memories()
        self.assertEqual(len(restored_mems), 1)
        self.assertEqual(restored_mems[0]["key"], "test_key")


if __name__ == "__main__":
    unittest.main()
