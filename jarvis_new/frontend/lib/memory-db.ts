import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface Memory {
  id: string;
  key: string;
  content: string;
  category:
    'General' | 'Preference' | 'Instruction' | 'Personal' | 'Work' | 'Technical' | 'Sensitive';
  permanence: 'permanent' | 'long_term' | 'temporary';
  importance: 'Low' | 'Medium' | 'High' | 'Critical';
  confidence: number;
  is_sensitive: boolean;
  source: string;
  tags: string[];
  access_count: number;
  last_accessed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Conversation {
  id: string;
  title: string;
  topic: string;
  project_id: string | null;
  summary: string;
  message_count: number;
  is_pinned: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  messages?: ConversationMessage[];
}

export interface ConversationMessage {
  id: string;
  conversation_id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

let dbInstance: DatabaseSync | null = null;

export function getDbPath(): string {
  if (process.env.JARVIS_DB_PATH) {
    return path.resolve(process.env.JARVIS_DB_PATH);
  }

  // Priority 1: parent data dir if running inside frontend/
  const parentDataDb = path.resolve(process.cwd(), '..', 'data', 'jarvis.db');
  if (fs.existsSync(path.dirname(parentDataDb))) {
    return parentDataDb;
  }

  // Priority 2: cwd data dir
  return path.resolve(process.cwd(), 'data', 'jarvis.db');
}

export function getMemoryDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA foreign_keys = ON;');

  db.exec(`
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
    CREATE INDEX IF NOT EXISTS idx_memories_key ON memories(key);
    CREATE INDEX IF NOT EXISTS idx_memories_category ON memories(category);
    CREATE INDEX IF NOT EXISTS idx_memories_importance ON memories(importance);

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
    CREATE INDEX IF NOT EXISTS idx_conversations_created ON conversations(created_at);

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id TEXT PRIMARY KEY,
      conversation_id TEXT NOT NULL,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      metadata TEXT DEFAULT '{}',
      created_at TEXT NOT NULL,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_conv_msgs_cid ON conversation_messages(conversation_id);
  `);

  dbInstance = db;
  return db;
}

export function getIstNowString(): string {
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset);
  return istTime.toISOString().replace('Z', '+05:30');
}

export function detectSensitivity(content: string, key = ''): boolean {
  const combined = `${key} ${content}`.toLowerCase();
  const sensitivePatterns = [
    /\b(?:password|passwd|pin|secret\s*key|api\s*key|token|auth)\s*[:=]\s*\S+/i,
    /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{4}\b/,
    /\b(?:ssn|bank\s*account|routing\s*number)\b/i,
  ];
  for (const pattern of sensitivePatterns) {
    if (pattern.test(combined)) return true;
  }
  const keywords = [
    'password',
    'private key',
    'bank account',
    'credit card',
    'security code',
    'social security',
  ];
  return keywords.some((kw) => combined.includes(kw));
}

// ---------------- MEMORIES CRUD ----------------

interface DbMemoryRow {
  id: string;
  key: string;
  content: string;
  category: string;
  permanence: string;
  importance: string;
  confidence: number;
  is_sensitive: number;
  source: string;
  tags: string;
  access_count: number;
  last_accessed_at: string | null;
  created_at: string;
  updated_at: string;
}

function parseMemoryRow(row: DbMemoryRow): Memory {
  let tags: string[] = [];
  try {
    tags = JSON.parse(row.tags || '[]');
  } catch {
    tags = [];
  }

  return {
    ...row,
    category: row.category as Memory['category'],
    permanence: row.permanence as Memory['permanence'],
    importance: row.importance as Memory['importance'],
    is_sensitive: Boolean(row.is_sensitive),
    tags,
  };
}

export function listMemories(options: {
  category?: string;
  search?: string;
  permanence?: string;
  includeSensitive?: boolean;
}): Memory[] {
  const db = getMemoryDb();
  const { category, search, permanence, includeSensitive = true } = options;

  let sql = 'SELECT * FROM memories WHERE 1=1';
  const params: (string | number)[] = [];

  if (category && category !== 'All') {
    sql += ' AND LOWER(category) = LOWER(?)';
    params.push(category);
  }

  if (permanence && permanence !== 'All') {
    sql += ' AND LOWER(permanence) = LOWER(?)';
    params.push(permanence);
  }

  if (!includeSensitive) {
    sql += ' AND is_sensitive = 0';
  }

  if (search && search.trim()) {
    sql += ' AND (key LIKE ? OR content LIKE ? OR tags LIKE ?)';
    const term = `%${search.trim()}%`;
    params.push(term, term, term);
  }

  sql += `
    ORDER BY 
      CASE importance
        WHEN 'Critical' THEN 1
        WHEN 'High' THEN 2
        WHEN 'Medium' THEN 3
        WHEN 'Low' THEN 4
        ELSE 5
      END ASC,
      updated_at DESC;
  `;

  const rows = db.prepare(sql).all(...params) as unknown as DbMemoryRow[];
  return rows.map(parseMemoryRow);
}

export function getMemory(id: string): Memory | null {
  const db = getMemoryDb();
  const row = db.prepare('SELECT * FROM memories WHERE id = ?;').get(id) as unknown as
    DbMemoryRow | undefined;
  return row ? parseMemoryRow(row) : null;
}

export function remember(data: {
  key: string;
  content: string;
  category?: Memory['category'];
  permanence?: Memory['permanence'];
  importance?: Memory['importance'];
  confidence?: number;
  is_sensitive?: boolean;
  source?: string;
  tags?: string[];
}): Memory {
  const db = getMemoryDb();
  const cleanKey = data.key.trim();
  const cleanContent = data.content.trim();
  if (!cleanKey || !cleanContent) {
    throw new Error('Key and content are required.');
  }

  const category = data.category || 'General';
  const permanence = data.permanence || 'permanent';
  const importance = data.importance || 'Medium';
  const confidence = data.confidence !== undefined ? data.confidence : 1.0;
  const isSensitive =
    data.is_sensitive !== undefined ? data.is_sensitive : detectSensitivity(cleanContent, cleanKey);
  const source = data.source || 'user';
  const tagsJson = JSON.stringify(data.tags || []);
  const nowStr = getIstNowString();

  // Check if an existing memory shares the same key (case-insensitive)
  const existing = db
    .prepare('SELECT id FROM memories WHERE LOWER(key) = LOWER(?);')
    .get(cleanKey) as { id: string } | undefined;

  if (existing) {
    // Update outdated memory
    db.prepare(
      `
      UPDATE memories
      SET content = ?, category = ?, permanence = ?, importance = ?,
          confidence = ?, is_sensitive = ?, source = ?, tags = ?,
          access_count = access_count + 1, updated_at = ?
      WHERE id = ?;
    `
    ).run(
      cleanContent,
      category,
      permanence,
      importance,
      confidence,
      isSensitive ? 1 : 0,
      source,
      tagsJson,
      nowStr,
      existing.id
    );
    return getMemory(existing.id)!;
  }

  // Create new memory
  const id = `mem_${Math.random().toString(36).substring(2, 12)}`;
  db.prepare(
    `
    INSERT INTO memories (
      id, key, content, category, permanence, importance,
      confidence, is_sensitive, source, tags, access_count,
      last_accessed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?);
  `
  ).run(
    id,
    cleanKey,
    cleanContent,
    category,
    permanence,
    importance,
    confidence,
    isSensitive ? 1 : 0,
    source,
    tagsJson,
    nowStr,
    nowStr
  );

  return getMemory(id)!;
}

export function updateMemory(
  id: string,
  data: Partial<Omit<Memory, 'id' | 'created_at' | 'updated_at'>>
): Memory | null {
  const existing = getMemory(id);
  if (!existing) return null;

  const db = getMemoryDb();
  const updates: string[] = [];
  const params: (string | number)[] = [];

  if (data.key !== undefined && data.key.trim()) {
    updates.push('key = ?');
    params.push(data.key.trim());
  }
  if (data.content !== undefined && data.content.trim()) {
    updates.push('content = ?');
    params.push(data.content.trim());
  }
  if (data.category !== undefined) {
    updates.push('category = ?');
    params.push(data.category);
  }
  if (data.permanence !== undefined) {
    updates.push('permanence = ?');
    params.push(data.permanence);
  }
  if (data.importance !== undefined) {
    updates.push('importance = ?');
    params.push(data.importance);
  }
  if (data.confidence !== undefined) {
    updates.push('confidence = ?');
    params.push(data.confidence);
  }
  if (data.is_sensitive !== undefined) {
    updates.push('is_sensitive = ?');
    params.push(data.is_sensitive ? 1 : 0);
  }
  if (data.tags !== undefined) {
    updates.push('tags = ?');
    params.push(JSON.stringify(data.tags));
  }

  if (updates.length === 0) return existing;

  const nowStr = getIstNowString();
  updates.push('updated_at = ?');
  params.push(nowStr);
  params.push(id);

  db.prepare(`UPDATE memories SET ${updates.join(', ')} WHERE id = ?;`).run(...params);
  return getMemory(id);
}

export function deleteMemory(id: string): boolean {
  const db = getMemoryDb();
  const res = db.prepare('DELETE FROM memories WHERE id = ?;').run(id);
  return (res.changes ?? 0) > 0;
}

export function retrieveRelevantMemories(query: string, limit = 5): Memory[] {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return [];

  const allMems = listMemories({});
  const tokens = cleanQuery.match(/\b[a-zA-Z0-9_\-]{3,}\b/g) || [];
  const stopWords = new Set(['the', 'and', 'for', 'that', 'this', 'with', 'what', 'where', 'how']);
  const filteredTokens = tokens.filter((t) => !stopWords.has(t));

  const scored: { score: number; mem: Memory }[] = [];

  for (const mem of allMems) {
    let score = 0;
    const memText = `${mem.key} ${mem.content} ${mem.tags.join(' ')} ${mem.category}`.toLowerCase();

    if (cleanQuery.includes(mem.key.toLowerCase()) || memText.includes(cleanQuery)) {
      score += 10;
    }

    for (const token of filteredTokens) {
      if (memText.includes(token)) {
        score += 2.5;
      }
    }

    if (mem.importance === 'Critical') score += 3;
    else if (mem.importance === 'High') score += 2;
    else if (mem.importance === 'Medium') score += 1;

    if (mem.permanence === 'permanent') score += 1.5;

    if (score > 0) {
      scored.push({ score, mem });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, limit).map((s) => s.mem);

  // Update telemetry
  if (top.length > 0) {
    const db = getMemoryDb();
    const nowStr = getIstNowString();
    for (const m of top) {
      m.access_count = (m.access_count || 0) + 1;
      m.last_accessed_at = nowStr;
      db.prepare(
        'UPDATE memories SET access_count = access_count + 1, last_accessed_at = ? WHERE id = ?;'
      ).run(nowStr, m.id);
    }
  }

  return top;
}

// ---------------- CONVERSATIONS CRUD ----------------

interface DbConversationRow {
  id: string;
  title: string;
  topic: string;
  project_id: string | null;
  summary: string;
  message_count: number;
  is_pinned: number;
  is_archived: number;
  created_at: string;
  updated_at: string;
}

interface DbMessageRow {
  id: string;
  conversation_id: string;
  role: string;
  content: string;
  metadata: string;
  created_at: string;
}

function parseConversationRow(row: DbConversationRow): Conversation {
  return {
    ...row,
    is_pinned: Boolean(row.is_pinned),
    is_archived: Boolean(row.is_archived),
  };
}

export function listConversations(options: {
  search?: string;
  project_id?: string;
  is_archived?: boolean;
}): Conversation[] {
  const db = getMemoryDb();
  const { search, project_id, is_archived = false } = options;

  let sql = 'SELECT * FROM conversations WHERE is_archived = ?';
  const params: (string | number)[] = [is_archived ? 1 : 0];

  if (project_id) {
    sql += ' AND project_id = ?';
    params.push(project_id);
  }

  if (search && search.trim()) {
    sql += ' AND (title LIKE ? OR topic LIKE ? OR summary LIKE ?)';
    const term = `%${search.trim()}%`;
    params.push(term, term, term);
  }

  sql += ' ORDER BY is_pinned DESC, updated_at DESC;';

  const rows = db.prepare(sql).all(...params) as unknown as DbConversationRow[];
  return rows.map(parseConversationRow);
}

export function getConversation(id: string, includeMessages = true): Conversation | null {
  const db = getMemoryDb();
  const row = db.prepare('SELECT * FROM conversations WHERE id = ?;').get(id) as unknown as
    DbConversationRow | undefined;

  if (!row) return null;
  const conv = parseConversationRow(row);

  if (includeMessages) {
    const msgRows = db
      .prepare(
        'SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY created_at ASC;'
      )
      .all(id) as unknown as DbMessageRow[];

    conv.messages = msgRows.map((m) => {
      let meta = {};
      try {
        meta = JSON.parse(m.metadata || '{}');
      } catch {
        meta = {};
      }
      return {
        id: m.id,
        conversation_id: m.conversation_id,
        role: m.role as ConversationMessage['role'],
        content: m.content,
        metadata: meta,
        created_at: m.created_at,
      };
    });
  }

  return conv;
}

export function createConversation(data: {
  title?: string;
  topic?: string;
  project_id?: string | null;
}): Conversation {
  const db = getMemoryDb();
  const id = `conv_${Math.random().toString(36).substring(2, 12)}`;
  const title = (data.title || 'New Session').trim();
  const topic = (data.topic || 'General').trim();
  const nowStr = getIstNowString();

  db.prepare(
    `
    INSERT INTO conversations (
      id, title, topic, project_id, summary, message_count,
      is_pinned, is_archived, created_at, updated_at
    ) VALUES (?, ?, ?, ?, '', 0, 0, 0, ?, ?);
  `
  ).run(id, title, topic, data.project_id ?? null, nowStr, nowStr);

  return getConversation(id, false)!;
}

export function addConversationMessage(
  conversationId: string,
  role: 'user' | 'assistant' | 'system',
  content: string,
  metadata?: Record<string, unknown>
): ConversationMessage {
  const db = getMemoryDb();
  const id = `msg_${Math.random().toString(36).substring(2, 12)}`;
  const nowStr = getIstNowString();
  const metaJson = JSON.stringify(metadata || {});

  db.prepare(
    `
    INSERT INTO conversation_messages (
      id, conversation_id, role, content, metadata, created_at
    ) VALUES (?, ?, ?, ?, ?, ?);
  `
  ).run(id, conversationId, role, content.trim(), metaJson, nowStr);

  db.prepare(
    `
    UPDATE conversations
    SET message_count = message_count + 1, updated_at = ?
    WHERE id = ?;
  `
  ).run(nowStr, conversationId);

  return {
    id,
    conversation_id: conversationId,
    role,
    content: content.trim(),
    metadata: metadata || {},
    created_at: nowStr,
  };
}

export function updateConversation(
  id: string,
  data: Partial<Pick<Conversation, 'title' | 'topic' | 'is_pinned' | 'is_archived' | 'summary'>>
): Conversation | null {
  const db = getMemoryDb();
  const updates: string[] = [];
  const params: (string | number)[] = [];

  if (data.title !== undefined) {
    updates.push('title = ?');
    params.push(data.title.trim());
  }
  if (data.topic !== undefined) {
    updates.push('topic = ?');
    params.push(data.topic.trim());
  }
  if (data.summary !== undefined) {
    updates.push('summary = ?');
    params.push(data.summary.trim());
  }
  if (data.is_pinned !== undefined) {
    updates.push('is_pinned = ?');
    params.push(data.is_pinned ? 1 : 0);
  }
  if (data.is_archived !== undefined) {
    updates.push('is_archived = ?');
    params.push(data.is_archived ? 1 : 0);
  }

  if (updates.length === 0) return getConversation(id);

  const nowStr = getIstNowString();
  updates.push('updated_at = ?');
  params.push(nowStr);
  params.push(id);

  db.prepare(`UPDATE conversations SET ${updates.join(', ')} WHERE id = ?;`).run(...params);
  return getConversation(id);
}

export function deleteConversation(id: string): boolean {
  const db = getMemoryDb();
  const res = db.prepare('DELETE FROM conversations WHERE id = ?;').run(id);
  return (res.changes ?? 0) > 0;
}

export function clearAllConversations(): number {
  const db = getMemoryDb();
  db.prepare('DELETE FROM conversation_messages;').run();
  const res = db.prepare('DELETE FROM conversations;').run();
  return Number(res.changes ?? 0);
}

// ---------------- EXPORT & BACKUP / RESTORE ----------------

export function exportMemories(format: 'json' | 'markdown' = 'json'): string {
  const memories = listMemories({});

  if (format === 'markdown') {
    const lines = [
      '# JARVIS Neural Memory Core Export',
      `Generated: ${getIstNowString()}`,
      `Total Stored Memories: ${memories.length}`,
      '',
    ];
    for (const m of memories) {
      const sens = m.is_sensitive ? ' [SENSITIVE]' : '';
      lines.push(`## ${m.key}${sens}`);
      lines.push(`- **Category:** ${m.category}`);
      lines.push(`- **Permanence:** ${m.permanence}`);
      lines.push(`- **Importance:** ${m.importance}`);
      lines.push(`- **Content:** ${m.content}`);
      lines.push(`- **Last Updated:** ${m.updated_at}`);
      lines.push('');
    }
    return lines.join('\n');
  }

  return JSON.stringify(
    {
      version: '1.0',
      export_date: getIstNowString(),
      total_count: memories.length,
      memories,
    },
    null,
    2
  );
}

export function createBackup(): Record<string, unknown> {
  const memories = listMemories({});
  const conversations = listConversations({});
  const allConvs = conversations.map((c) => getConversation(c.id, true)!);

  return {
    app: 'JARVIS Neural Assistant',
    version: '2.0',
    backup_timestamp: getIstNowString(),
    memories_count: memories.length,
    conversations_count: conversations.length,
    data: {
      memories,
      conversations: allConvs,
    },
  };
}

export function restoreBackup(
  backupData: Record<string, unknown>,
  mergeMode: 'merge' | 'replace' = 'merge'
): { status: string; restored_memories: number; restored_conversations: number } {
  if (!backupData || typeof backupData !== 'object' || !('data' in backupData)) {
    throw new Error("Invalid backup format: missing 'data' object.");
  }

  const data = backupData.data as {
    memories?: Memory[];
    conversations?: Conversation[];
  };

  const rawMems = data.memories || [];
  const rawConvs = data.conversations || [];
  const db = getMemoryDb();

  if (mergeMode === 'replace') {
    db.prepare('DELETE FROM memories;').run();
    db.prepare('DELETE FROM conversation_messages;').run();
    db.prepare('DELETE FROM conversations;').run();
  }

  let restoredMems = 0;
  for (const m of rawMems) {
    db.prepare(
      `
      INSERT OR REPLACE INTO memories (
        id, key, content, category, permanence, importance,
        confidence, is_sensitive, source, tags, access_count,
        last_accessed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `
    ).run(
      m.id || `mem_${Math.random().toString(36).substring(2, 12)}`,
      m.key,
      m.content,
      m.category || 'General',
      m.permanence || 'permanent',
      m.importance || 'Medium',
      m.confidence ?? 1.0,
      m.is_sensitive ? 1 : 0,
      m.source || 'user',
      JSON.stringify(m.tags || []),
      m.access_count || 0,
      m.last_accessed_at ?? null,
      m.created_at || getIstNowString(),
      m.updated_at || getIstNowString()
    );
    restoredMems++;
  }

  let restoredConvs = 0;
  for (const c of rawConvs) {
    const cid = c.id || `conv_${Math.random().toString(36).substring(2, 12)}`;
    db.prepare(
      `
      INSERT OR REPLACE INTO conversations (
        id, title, topic, project_id, summary, message_count,
        is_pinned, is_archived, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?);
    `
    ).run(
      cid,
      c.title || 'Restored Session',
      c.topic || 'General',
      c.project_id ?? null,
      c.summary || '',
      c.message_count || 0,
      c.is_pinned ? 1 : 0,
      c.is_archived ? 1 : 0,
      c.created_at || getIstNowString(),
      c.updated_at || getIstNowString()
    );
    restoredConvs++;

    if (Array.isArray(c.messages)) {
      for (const msg of c.messages) {
        db.prepare(
          `
          INSERT OR REPLACE INTO conversation_messages (
            id, conversation_id, role, content, metadata, created_at
          ) VALUES (?, ?, ?, ?, ?, ?);
        `
        ).run(
          msg.id || `msg_${Math.random().toString(36).substring(2, 12)}`,
          cid,
          msg.role || 'user',
          msg.content || '',
          JSON.stringify(msg.metadata || {}),
          msg.created_at || getIstNowString()
        );
      }
    }
  }

  return {
    status: 'success',
    restored_memories: restoredMems,
    restored_conversations: restoredConvs,
  };
}
