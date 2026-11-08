"""Long-Term Memory System and Conversation Memory for JARVIS.

Handles persistent SQLite storage, deduplication, outdated memory updating,
sensitivity detection, relevance scoring, conversation session tracking,
and backup / restore operations.
"""

from __future__ import annotations

from datetime import datetime
import json
import logging
import os
import re
import sqlite3
import uuid
from zoneinfo import ZoneInfo

from reminders import IST_TZ, get_current_ist, get_default_db_path, row_to_dict

logger = logging.getLogger("jarvis.memory")

# Categories supported by JARVIS Memory System
MEMORY_CATEGORIES = (
    "General",
    "Preference",
    "Instruction",
    "Personal",
    "Work",
    "Technical",
    "Sensitive",
)

PERMANENCE_LEVELS = ("permanent", "long_term", "temporary")
IMPORTANCE_LEVELS = ("Low", "Medium", "High", "Critical")

# Sensitive information patterns (passwords, auth tokens, banking, credit cards)
SENSITIVE_PATTERNS = [
    re.compile(r"\b(?:password|passwd|pin|secret\s*key|api\s*key|token|auth)\s*[:=]\s*\S+", re.IGNORECASE),
    re.compile(r"\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b"),  # Credit card format
    re.compile(r"\b(?:ssn|bank\s*account|routing\s*number)\b", re.IGNORECASE),
]


def detect_sensitivity(content: str, key: str = "") -> bool:
    """Analyze text to determine if it contains sensitive, confidential, or security-critical data."""
    combined = f"{key} {content}".lower()
    for pattern in SENSITIVE_PATTERNS:
        if pattern.search(combined):
            return True
    sensitive_keywords = ["password", "private key", "bank account", "credit card", "security code", "social security"]
    return any(kw in combined for kw in sensitive_keywords)


def init_memory_db(db_path: str | None = None) -> str:
    """Initialize memory and conversation tables with WAL mode and foreign key constraints."""
    path = db_path or get_default_db_path()
    os.makedirs(os.path.dirname(path), exist_ok=True)

    with sqlite3.connect(path) as conn:
        conn.execute("PRAGMA journal_mode = WAL;")
        conn.execute("PRAGMA busy_timeout = 5000;")
        conn.execute("PRAGMA foreign_keys = ON;")

        # 1. Long-Term Memory Table
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS memories (
                id TEXT PRIMARY KEY,
                key TEXT NOT NULL,
                content TEXT NOT NULL,
                category TEXT DEFAULT 'General',
                permanence TEXT DEFAULT 'permanent',
                importance TEXT DEFAULT 'Medium',
                confidence REAL DEFAULT 1.0,
                is_sensitive INTEGER DEFAULT 0,
                source TEXT DEFAULT 'user',
                tags TEXT DEFAULT '[]',
                access_count INTEGER DEFAULT 0,
                last_accessed_at TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_memories_key ON memories(key);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(category);")
        conn.execute("CREATE INDEX IF NOT EXISTS idx_memories_importance ON memories(importance);")

        # 2. Conversation Sessions Table
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS conversations (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                topic TEXT DEFAULT 'General',
                project_id TEXT,
                summary TEXT DEFAULT '',
                message_count INTEGER DEFAULT 0,
                is_pinned INTEGER DEFAULT 0,
                is_archived INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conversations_created ON conversations(created_at);")

        # 3. Conversation Messages Table
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS conversation_messages (
                id TEXT PRIMARY KEY,
                conversation_id TEXT NOT NULL,
                role TEXT NOT NULL,
                content TEXT NOT NULL,
                metadata TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
            );
            """
        )
        conn.execute("CREATE INDEX IF NOT EXISTS idx_conv_msgs_cid ON conversation_messages(conversation_id);")
        conn.commit()

    return path


class MemoryService:
    """Core intelligent engine for JARVIS Long-Term Memory and Conversation Persistence."""

    def __init__(self, db_path: str | None = None) -> None:
        self.db_path = init_memory_db(db_path)

    # ---------------- SMART MEMORY OPERATIONS ----------------

    def remember(
        self,
        key: str,
        content: str,
        category: str = "General",
        permanence: str = "permanent",
        importance: str = "Medium",
        confidence: float = 1.0,
        is_sensitive: bool | None = None,
        source: str = "user",
        tags: list[str] | None = None,
    ) -> dict:
        """Store or update a memory. Automatically detects duplicates or updates outdated memories."""
        clean_key = key.strip()
        clean_content = content.strip()
        if not clean_key or not clean_content:
            raise ValueError("Memory key and content cannot be empty.")

        # Validate category and levels
        clean_cat = category.capitalize() if category.capitalize() in MEMORY_CATEGORIES else "General"
        clean_perm = permanence.lower() if permanence.lower() in PERMANENCE_LEVELS else "permanent"
        clean_imp = importance.capitalize() if importance.capitalize() in IMPORTANCE_LEVELS else "Medium"
        tags_json = json.dumps(tags or [])

        # Auto-detect sensitivity if not explicitly specified
        detected_sensitive = detect_sensitivity(clean_content, clean_key) if is_sensitive is None else bool(is_sensitive)
        if detected_sensitive:
            clean_cat = "Sensitive"

        now_str = get_current_ist().isoformat()

        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()

            # Check for existing memory with the same key (case-insensitive) or very close content
            cur.execute(
                "SELECT id, content, access_count FROM memories WHERE LOWER(key) = LOWER(?);",
                (clean_key,),
            )
            existing = cur.fetchone()

            if existing:
                # Update outdated memory instead of creating a duplicate
                mem_id, old_content, old_access_count = existing
                cur.execute(
                    """
                    UPDATE memories
                    SET content = ?, category = ?, permanence = ?, importance = ?,
                        confidence = ?, is_sensitive = ?, source = ?, tags = ?,
                        access_count = access_count + 1, updated_at = ?
                    WHERE id = ?;
                    """,
                    (
                        clean_content,
                        clean_cat,
                        clean_perm,
                        clean_imp,
                        confidence,
                        1 if detected_sensitive else 0,
                        source,
                        tags_json,
                        now_str,
                        mem_id,
                    ),
                )
                conn.commit()
                logger.info("Updated existing memory '%s' (%s)", clean_key, mem_id)
                return self.get_memory(mem_id)  # type: ignore

            # Create new memory
            mem_id = f"mem_{uuid.uuid4().hex[:10]}"
            cur.execute(
                """
                INSERT INTO memories (
                    id, key, content, category, permanence, importance,
                    confidence, is_sensitive, source, tags, access_count,
                    last_accessed_at, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?);
                """,
                (
                    mem_id,
                    clean_key,
                    clean_content,
                    clean_cat,
                    clean_perm,
                    clean_imp,
                    confidence,
                    1 if detected_sensitive else 0,
                    source,
                    tags_json,
                    now_str,
                    now_str,
                ),
            )
            conn.commit()
            logger.info("Stored new memory '%s' (%s)", clean_key, mem_id)

        return self.get_memory(mem_id)  # type: ignore

    def get_memory(self, memory_id: str) -> dict | None:
        """Retrieve a specific memory by ID."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM memories WHERE id = ?;", (memory_id,))
            row = cur.fetchone()
            if not row:
                return None
            res = row_to_dict(row, cur.description)
            res["tags"] = json.loads(res.get("tags") or "[]")
            res["is_sensitive"] = bool(res.get("is_sensitive"))
            return res

    def get_memory_by_key(self, key: str) -> dict | None:
        """Retrieve a memory by its key."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM memories WHERE LOWER(key) = LOWER(?);", (key.strip(),))
            row = cur.fetchone()
            if not row:
                return None
            res = row_to_dict(row, cur.description)
            res["tags"] = json.loads(res.get("tags") or "[]")
            res["is_sensitive"] = bool(res.get("is_sensitive"))
            return res

    def update_memory(
        self,
        memory_id: str,
        content: str | None = None,
        key: str | None = None,
        category: str | None = None,
        permanence: str | None = None,
        importance: str | None = None,
        confidence: float | None = None,
        is_sensitive: bool | None = None,
        tags: list[str] | None = None,
    ) -> dict | None:
        """Update fields of an existing memory."""
        existing = self.get_memory(memory_id)
        if not existing:
            return None

        updates: list[str] = []
        params: list[object] = []

        if key is not None and key.strip():
            updates.append("key = ?")
            params.append(key.strip())
        if content is not None and content.strip():
            updates.append("content = ?")
            params.append(content.strip())
        if category is not None:
            updates.append("category = ?")
            params.append(category.capitalize())
        if permanence is not None:
            updates.append("permanence = ?")
            params.append(permanence.lower())
        if importance is not None:
            updates.append("importance = ?")
            params.append(importance.capitalize())
        if confidence is not None:
            updates.append("confidence = ?")
            params.append(float(confidence))
        if is_sensitive is not None:
            updates.append("is_sensitive = ?")
            params.append(1 if is_sensitive else 0)
        if tags is not None:
            updates.append("tags = ?")
            params.append(json.dumps(tags))

        if not updates:
            return existing

        now_str = get_current_ist().isoformat()
        updates.append("updated_at = ?")
        params.append(now_str)
        params.append(memory_id)

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(f"UPDATE memories SET {', '.join(updates)} WHERE id = ?;", params)
            conn.commit()

        return self.get_memory(memory_id)

    def delete_memory(self, memory_id: str) -> bool:
        """Permanently delete a memory record."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM memories WHERE id = ?;", (memory_id,))
            conn.commit()
            return cur.rowcount > 0

    def list_memories(
        self,
        category: str | None = None,
        search: str | None = None,
        permanence: str | None = None,
        include_sensitive: bool = True,
    ) -> list[dict]:
        """List and filter memories."""
        query = "SELECT * FROM memories WHERE 1=1"
        params: list[object] = []

        if category and category.lower() != "all":
            query += " AND LOWER(category) = LOWER(?)"
            params.append(category)

        if permanence and permanence.lower() != "all":
            query += " AND LOWER(permanence) = LOWER(?)"
            params.append(permanence)

        if not include_sensitive:
            query += " AND is_sensitive = 0"

        if search and search.strip():
            query += " AND (key LIKE ? OR content LIKE ? OR tags LIKE ?)"
            term = f"%{search.strip()}%"
            params.extend([term, term, term])

        query += """
            ORDER BY 
                CASE importance
                    WHEN 'Critical' THEN 1
                    WHEN 'High' THEN 2
                    WHEN 'Medium' THEN 3
                    WHEN 'Low' THEN 4
                    ELSE 5
                END ASC,
                updated_at DESC;
        """

        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute(query, params)
            rows = cur.fetchall()
            out = []
            for r in rows:
                item = row_to_dict(r, cur.description)
                item["tags"] = json.loads(item.get("tags") or "[]")
                item["is_sensitive"] = bool(item.get("is_sensitive"))
                out.append(item)
            return out

    def retrieve_relevant_memories(self, query: str, limit: int = 5) -> list[dict]:
        """Retrieve the most relevant memories for a conversational query using token and category scoring.
        
        Does not dump the whole database; only surfaces the highest scoring context items.
        Also increments access telemetry.
        """
        clean_query = query.strip().lower()
        if not clean_query:
            return []

        # Tokenize query words (3+ chars)
        tokens = [w for w in re.findall(r"\b[a-zA-Z0-9_\-]{3,}\b", clean_query) if w not in {"the", "and", "for", "that", "this", "with", "what", "where", "how"}]
        all_mems = self.list_memories()

        scored = []
        now_str = get_current_ist().isoformat()

        for mem in all_mems:
            score = 0.0
            mem_text = f"{mem['key']} {mem['content']} {' '.join(mem['tags'])} {mem['category']}".lower()

            # Exact phrase match gives major boost
            if clean_query in mem_text or mem["key"].lower() in clean_query:
                score += 10.0

            # Token matches
            for token in tokens:
                if token in mem_text:
                    score += 2.5

            # Importance weighting
            imp = mem.get("importance", "Medium")
            if imp == "Critical":
                score += 3.0
            elif imp == "High":
                score += 2.0
            elif imp == "Medium":
                score += 1.0

            # Permanence boost
            if mem.get("permanence") == "permanent":
                score += 1.5

            if score > 0:
                scored.append((score, mem))

        # Sort by score descending
        scored.sort(key=lambda x: x[0], reverse=True)
        top = [item[1] for item in scored[:limit]]

        # Record access telemetry for returned memories
        if top:
            with sqlite3.connect(self.db_path) as conn:
                for m in top:
                    m["access_count"] = m.get("access_count", 0) + 1
                    m["last_accessed_at"] = now_str
                    conn.execute(
                        "UPDATE memories SET access_count = access_count + 1, last_accessed_at = ? WHERE id = ?;",
                        (now_str, m["id"]),
                    )
                conn.commit()

        return top

    # ---------------- CONVERSATION PERSISTENCE ----------------

    def create_conversation(
        self,
        title: str = "New Session",
        topic: str = "General",
        project_id: str | None = None,
    ) -> dict:
        """Create a new persistent conversation session."""
        conv_id = f"conv_{uuid.uuid4().hex[:10]}"
        now_str = get_current_ist().isoformat()

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO conversations (
                    id, title, topic, project_id, summary, message_count,
                    is_pinned, is_archived, created_at, updated_at
                ) VALUES (?, ?, ?, ?, '', 0, 0, 0, ?, ?);
                """,
                (conv_id, title.strip(), topic.strip(), project_id, now_str, now_str),
            )
            conn.commit()

        return self.get_conversation(conv_id)  # type: ignore

    def get_conversation(self, conversation_id: str, include_messages: bool = False) -> dict | None:
        """Retrieve conversation session metadata and optionally its messages."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("SELECT * FROM conversations WHERE id = ?;", (conversation_id,))
            row = cur.fetchone()
            if not row:
                return None
            res = row_to_dict(row, cur.description)
            res["is_pinned"] = bool(res.get("is_pinned"))
            res["is_archived"] = bool(res.get("is_archived"))

            if include_messages:
                cur.execute(
                    "SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY created_at ASC;",
                    (conversation_id,),
                )
                msg_rows = cur.fetchall()
                messages = []
                for mr in msg_rows:
                    m = row_to_dict(mr, cur.description)
                    m["metadata"] = json.loads(m.get("metadata") or "{}")
                    messages.append(m)
                res["messages"] = messages

            return res

    def add_message(
        self,
        conversation_id: str,
        role: str,
        content: str,
        metadata: dict | None = None,
    ) -> dict:
        """Record a message in a conversation session."""
        conv = self.get_conversation(conversation_id)
        if not conv:
            # Auto-create conversation session if it doesn't exist
            self.create_conversation(title=f"Session {conversation_id[:6]}")

        msg_id = f"msg_{uuid.uuid4().hex[:10]}"
        now_str = get_current_ist().isoformat()
        meta_json = json.dumps(metadata or {})

        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                """
                INSERT INTO conversation_messages (
                    id, conversation_id, role, content, metadata, created_at
                ) VALUES (?, ?, ?, ?, ?, ?);
                """,
                (msg_id, conversation_id, role, content.strip(), meta_json, now_str),
            )
            # Update conversation message count and updated_at
            conn.execute(
                """
                UPDATE conversations
                SET message_count = message_count + 1, updated_at = ?
                WHERE id = ?;
                """,
                (now_str, conversation_id),
            )
            conn.commit()

        return {
            "id": msg_id,
            "conversation_id": conversation_id,
            "role": role,
            "content": content.strip(),
            "metadata": metadata or {},
            "created_at": now_str,
        }

    def list_conversations(
        self,
        search: str | None = None,
        project_id: str | None = None,
        is_archived: bool = False,
    ) -> list[dict]:
        """List conversation sessions with filtering and search."""
        query = "SELECT * FROM conversations WHERE is_archived = ?"
        params: list[object] = [1 if is_archived else 0]

        if project_id:
            query += " AND project_id = ?"
            params.append(project_id)

        if search and search.strip():
            query += " AND (title LIKE ? OR topic LIKE ? OR summary LIKE ?)"
            term = f"%{search.strip()}%"
            params.extend([term, term, term])

        query += " ORDER BY is_pinned DESC, updated_at DESC;"

        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute(query, params)
            rows = cur.fetchall()
            out = []
            for r in rows:
                item = row_to_dict(r, cur.description)
                item["is_pinned"] = bool(item.get("is_pinned"))
                item["is_archived"] = bool(item.get("is_archived"))
                out.append(item)
            return out

    def search_conversation_messages(self, query: str, limit: int = 15) -> list[dict]:
        """Search across all conversation transcripts for matching text."""
        term = f"%{query.strip()}%"
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute(
                """
                SELECT m.*, c.title AS conversation_title, c.topic AS conversation_topic
                FROM conversation_messages m
                JOIN conversations c ON m.conversation_id = c.id
                WHERE m.content LIKE ?
                ORDER BY m.created_at DESC
                LIMIT ?;
                """,
                (term, limit),
            )
            rows = cur.fetchall()
            out = []
            for r in rows:
                item = row_to_dict(r, cur.description)
                item["metadata"] = json.loads(item.get("metadata") or "{}")
                out.append(item)
            return out

    def summarize_conversation(self, conversation_id: str) -> str:
        """Generate a concise textual summary of conversation messages."""
        conv = self.get_conversation(conversation_id, include_messages=True)
        if not conv or not conv.get("messages"):
            return "No messages recorded in this conversation."

        messages = conv["messages"]
        user_queries = [m["content"] for m in messages if m["role"] == "user"]
        assistant_points = [m["content"] for m in messages if m["role"] == "assistant"]

        summary = (
            f"Conversation with {len(messages)} messages. "
            f"Key topics inquired by user: {', '.join(user_queries[:3]) if user_queries else 'N/A'}. "
            f"Recent assistance: {assistant_points[-1][:120] if assistant_points else 'N/A'}..."
        )

        now_str = get_current_ist().isoformat()
        with sqlite3.connect(self.db_path) as conn:
            conn.execute(
                "UPDATE conversations SET summary = ?, updated_at = ? WHERE id = ?;",
                (summary, now_str, conversation_id),
            )
            conn.commit()

        return summary

    def delete_conversation(self, conversation_id: str) -> bool:
        """Delete a conversation and its messages."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM conversations WHERE id = ?;", (conversation_id,))
            conn.commit()
            return cur.rowcount > 0

    def clear_all_conversations(self) -> int:
        """Clear all conversation history (requires explicit user confirmation in caller)."""
        with sqlite3.connect(self.db_path) as conn:
            cur = conn.cursor()
            cur.execute("DELETE FROM conversation_messages;")
            cur.execute("DELETE FROM conversations;")
            conn.commit()
            return cur.rowcount

    # ---------------- EXPORT & BACKUP / RESTORE ----------------

    def export_memories(self, format_type: str = "json") -> str:
        """Export all memories in JSON or Markdown format."""
        memories = self.list_memories()

        if format_type.lower() == "markdown":
            lines = [
                "# JARVIS Neural Memory Core Export",
                f"Generated on: {get_current_ist().strftime('%Y-%m-%d %H:%M:%S IST')}",
                f"Total Memories: {len(memories)}",
                "",
            ]
            for m in memories:
                sens = " [SENSITIVE]" if m["is_sensitive"] else ""
                lines.append(f"## {m['key']}{sens}")
                lines.append(f"- **Category:** {m['category']}")
                lines.append(f"- **Permanence:** {m['permanence']}")
                lines.append(f"- **Importance:** {m['importance']}")
                lines.append(f"- **Content:** {m['content']}")
                lines.append(f"- **Last Updated:** {m['updated_at']}")
                lines.append("")
            return "\n".join(lines)

        # Default JSON export
        return json.dumps(
            {
                "version": "1.0",
                "export_date": get_current_ist().isoformat(),
                "total_count": len(memories),
                "memories": memories,
            },
            indent=2,
        )

    def create_backup(self) -> dict:
        """Create a full JSON backup of memories and conversations."""
        memories = self.list_memories()
        conversations = self.list_conversations()

        # Fetch messages for all conversations
        all_convs_with_msgs = []
        for c in conversations:
            detailed = self.get_conversation(c["id"], include_messages=True)
            if detailed:
                all_convs_with_msgs.append(detailed)

        return {
            "app": "JARVIS Neural Assistant",
            "version": "2.0",
            "backup_timestamp": get_current_ist().isoformat(),
            "memories_count": len(memories),
            "conversations_count": len(conversations),
            "data": {
                "memories": memories,
                "conversations": all_convs_with_msgs,
            },
        }

    def restore_backup(self, backup_data: dict, merge_mode: str = "merge") -> dict:
        """Restore memory and conversation data from a backup dict.
        
        merge_mode: 'merge' (add or update existing) or 'replace' (wipe and replace)
        """
        if not isinstance(backup_data, dict) or "data" not in backup_data:
            raise ValueError("Invalid backup format: missing 'data' root object.")

        data = backup_data["data"]
        raw_mems = data.get("memories", [])
        raw_convs = data.get("conversations", [])

        restored_mems = 0
        restored_convs = 0

        with sqlite3.connect(self.db_path) as conn:
            if merge_mode == "replace":
                conn.execute("DELETE FROM memories;")
                conn.execute("DELETE FROM conversation_messages;")
                conn.execute("DELETE FROM conversations;")

            # Restore memories
            for m in raw_mems:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO memories (
                        id, key, content, category, permanence, importance,
                        confidence, is_sensitive, source, tags, access_count,
                        last_accessed_at, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        m.get("id") or f"mem_{uuid.uuid4().hex[:10]}",
                        m["key"],
                        m["content"],
                        m.get("category", "General"),
                        m.get("permanence", "permanent"),
                        m.get("importance", "Medium"),
                        m.get("confidence", 1.0),
                        1 if m.get("is_sensitive") else 0,
                        m.get("source", "user"),
                        json.dumps(m.get("tags") or []),
                        m.get("access_count", 0),
                        m.get("last_accessed_at"),
                        m.get("created_at") or get_current_ist().isoformat(),
                        m.get("updated_at") or get_current_ist().isoformat(),
                    ),
                )
                restored_mems += 1

            # Restore conversations and messages
            for c in raw_convs:
                cid = c.get("id") or f"conv_{uuid.uuid4().hex[:10]}"
                conn.execute(
                    """
                    INSERT OR REPLACE INTO conversations (
                        id, title, topic, project_id, summary, message_count,
                        is_pinned, is_archived, created_at, updated_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
                    """,
                    (
                        cid,
                        c.get("title", "Restored Session"),
                        c.get("topic", "General"),
                        c.get("project_id"),
                        c.get("summary", ""),
                        c.get("message_count", 0),
                        1 if c.get("is_pinned") else 0,
                        1 if c.get("is_archived") else 0,
                        c.get("created_at") or get_current_ist().isoformat(),
                        c.get("updated_at") or get_current_ist().isoformat(),
                    ),
                )
                restored_convs += 1

                for msg in c.get("messages", []):
                    conn.execute(
                        """
                        INSERT OR REPLACE INTO conversation_messages (
                            id, conversation_id, role, content, metadata, created_at
                        ) VALUES (?, ?, ?, ?, ?, ?);
                        """,
                        (
                            msg.get("id") or f"msg_{uuid.uuid4().hex[:10]}",
                            cid,
                            msg.get("role", "user"),
                            msg.get("content", ""),
                            json.dumps(msg.get("metadata") or {}),
                            msg.get("created_at") or get_current_ist().isoformat(),
                        ),
                    )

            conn.commit()

        return {
            "status": "success",
            "restored_memories": restored_mems,
            "restored_conversations": restored_convs,
            "mode": merge_mode,
        }


# Global singleton
_memory_service: MemoryService | None = None


def get_memory_service() -> MemoryService:
    """Return the global MemoryService singleton."""
    global _memory_service
    if _memory_service is None:
        _memory_service = MemoryService()
    return _memory_service
