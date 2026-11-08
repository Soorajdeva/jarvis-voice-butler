from __future__ import annotations

import json
import logging
from typing import Any

from livekit.agents import RunContext, function_tool

from memory import (
    MemoryService,
    detect_sensitivity,
    get_memory_service,
)

logger = logging.getLogger("tools.memory")


class MemoryTools:
    """Agent tools for Jarvis to manage long-term personal memory and conversation recall."""

    def __init__(
        self,
        service: MemoryService | None = None,
        publish_callback=None,
    ) -> None:
        self.service = service or get_memory_service()
        self.publish_callback = publish_callback

    @property
    def tools(self) -> list:
        return [
            self.remember_information,
            self.recall_memories,
            self.update_memory,
            self.forget_memory,
            self.search_conversation_history,
            self.summarize_past_conversation,
        ]

    async def _broadcast_update(self, action: str, data: Any) -> None:
        """Notify the frontend HUD via LiveKit data channel topic jarvis.memory."""
        if not self.publish_callback:
            return
        try:
            payload = json.dumps({"type": action, "data": data})
            res = self.publish_callback("jarvis.memory", payload)
            if hasattr(res, "__await__"):
                await res
        except Exception as exc:
            logger.debug("Could not broadcast memory event: %s", exc)

    @function_tool()
    async def remember_information(
        self,
        context: RunContext,
        key: str,
        content: str,
        category: str = "General",
        permanence: str = "permanent",
        importance: str = "Medium",
        is_sensitive: bool = False,
    ) -> str:
        """Store a personal preference, habit, instruction, or key fact in Jarvis's long-term memory bank.

        If sensitive info (e.g. passwords, payment data) is detected, Jarvis must confirm with the user before calling this.
        Updates outdated memory if the key already exists.

        Args:
            key: Concise label or topic (e.g. 'coding_preference', 'beverage_preference', 'sister_birthday').
            content: The detailed knowledge or preference to remember.
            category: 'Preference', 'Instruction', 'Personal', 'Work', 'Technical', or 'General'.
            permanence: 'permanent' (core traits/preferences), 'long_term' (current projects/habits), or 'temporary'.
            importance: 'Low', 'Medium', 'High', or 'Critical'.
            is_sensitive: Set to True if this contains private personal data.
        """
        # Privacy check: if sensitive keywords detected and not confirmed
        if detect_sensitivity(content, key) and not is_sensitive:
            is_sensitive = True

        mem = self.service.remember(
            key=key,
            content=content,
            category=category,
            permanence=permanence,
            importance=importance,
            is_sensitive=is_sensitive,
            source="assistant_inferred",
        )

        await self._broadcast_update("memory_saved", mem)
        return f"Successfully stored memory for '{key}'. Content: '{content}'. Category: {mem['category']}."

    @function_tool()
    async def recall_memories(
        self,
        context: RunContext,
        query: str,
        category: str = "",
    ) -> str:
        """Retrieve relevant memories from Jarvis's neural memory bank matching a topic or inquiry.

        Args:
            query: Topic or question to search (e.g. 'what coffee do I drink', 'python coding guidelines').
            category: Optional category filter ('Preference', 'Instruction', 'Personal', 'Work', 'Technical').
        """
        if category and category.lower() != "all":
            all_mems = self.service.list_memories(category=category, search=query)
        else:
            all_mems = self.service.retrieve_relevant_memories(query, limit=5)

        if not all_mems:
            return f"I have no stored memories matching '{query}'."

        lines = [f"Found {len(all_mems)} relevant memories:"]
        for m in all_mems:
            lines.append(f"- [{m['category']}] {m['key']}: {m['content']}")

        return "\n".join(lines)

    @function_tool()
    async def update_memory(
        self,
        context: RunContext,
        key_or_id: str,
        new_content: str,
        new_importance: str = "",
    ) -> str:
        """Update or correct an existing memory when the user's preference or facts change.

        Args:
            key_or_id: The memory ID or key to update.
            new_content: The new updated content.
            new_importance: Optional updated importance level ('Low', 'Medium', 'High', 'Critical').
        """
        # Look up by ID or key
        target = self.service.get_memory(key_or_id) or self.service.get_memory_by_key(key_or_id)
        if not target:
            return f"No existing memory found matching '{key_or_id}' to update."

        updated = self.service.update_memory(
            target["id"],
            content=new_content,
            importance=new_importance or None,
        )

        await self._broadcast_update("memory_updated", updated)
        return f"Updated memory '{target['key']}'. New content: '{new_content}'."

    @function_tool()
    async def forget_memory(
        self,
        context: RunContext,
        key_or_id: str,
    ) -> str:
        """Delete a memory from Jarvis's memory bank by key or ID.

        Args:
            key_or_id: The memory ID or key to remove.
        """
        target = self.service.get_memory(key_or_id) or self.service.get_memory_by_key(key_or_id)
        if not target:
            return f"No memory found matching '{key_or_id}' to delete."

        success = self.service.delete_memory(target["id"])
        if success:
            await self._broadcast_update("memory_deleted", {"id": target["id"], "key": target["key"]})
            return f"Memory '{target['key']}' has been permanently deleted from my memory bank."
        return f"Failed to delete memory '{key_or_id}'."

    @function_tool()
    async def search_conversation_history(
        self,
        context: RunContext,
        query: str,
    ) -> str:
        """Search previous conversation messages and discussions across all sessions.

        Args:
            query: The topic, phrase, or keyword to search across past conversations.
        """
        results = self.service.search_conversation_messages(query, limit=5)
        if not results:
            return f"No previous conversations found matching '{query}'."

        lines = [f"Found {len(results)} past messages matching '{query}':"]
        for r in results:
            lines.append(f"- [{r.get('conversation_title')}] ({r['role']}): {r['content']}")

        return "\n".join(lines)

    @function_tool()
    async def summarize_past_conversation(
        self,
        context: RunContext,
        conversation_id: str,
    ) -> str:
        """Generate a concise summary of a specific past conversation session.

        Args:
            conversation_id: The ID of the conversation to summarize.
        """
        summary = self.service.summarize_conversation(conversation_id)
        return f"Conversation summary: {summary}"
