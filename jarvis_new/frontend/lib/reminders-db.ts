import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export interface Reminder {
  id: string;
  title: string;
  description: string;
  remind_at: string;
  category: 'General' | 'Work' | 'Personal' | 'Health' | 'Finance';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  recurring: 'none' | 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly';
  status: 'pending' | 'snoozed' | 'completed';
  snooze_count: number;
  last_notified_at: string | null;
  created_at: string;
  updated_at: string;
}

export type ReminderView = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed' | 'pending';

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
  const cwdDataDb = path.resolve(process.cwd(), 'data', 'jarvis.db');
  return cwdDataDb;
}

export function getDb(): DatabaseSync {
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
    CREATE INDEX IF NOT EXISTS idx_reminders_remind_at ON reminders(remind_at);
    CREATE INDEX IF NOT EXISTS idx_reminders_status ON reminders(status);
  `);

  dbInstance = db;
  return db;
}

export function getIstNowString(): string {
  // Format current ISO in IST (UTC+5:30)
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istTime = new Date(now.getTime() + istOffset);
  return istTime.toISOString().replace('Z', '+05:30');
}

export function listReminders(options: {
  view?: ReminderView;
  category?: string;
  priority?: string;
  search?: string;
}): Reminder[] {
  const db = getDb();
  const { view = 'all', category, priority, search } = options;

  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset);
  const nowStr = istNow.toISOString().replace('Z', '+05:30');

  // Compute today's IST start and end strings
  const year = istNow.getUTCFullYear();
  const month = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istNow.getUTCDate()).padStart(2, '0');
  const todayStart = `${year}-${month}-${day}T00:00:00.000+05:30`;
  const todayEnd = `${year}-${month}-${day}T23:59:59.999+05:30`;

  let sql = 'SELECT * FROM reminders WHERE 1=1';
  const params: (string | number)[] = [];

  if (view === 'today') {
    sql += ' AND status != ? AND remind_at >= ? AND remind_at <= ?';
    params.push('completed', todayStart, todayEnd);
  } else if (view === 'upcoming') {
    sql += ' AND status != ? AND remind_at > ?';
    params.push('completed', nowStr);
  } else if (view === 'overdue') {
    sql += ' AND status != ? AND remind_at < ?';
    params.push('completed', nowStr);
  } else if (view === 'completed') {
    sql += ' AND status = ?';
    params.push('completed');
  } else if (view === 'pending') {
    sql += " AND status IN ('pending', 'snoozed')";
  }

  if (category && category !== 'All') {
    sql += ' AND LOWER(category) = LOWER(?)';
    params.push(category);
  }

  if (priority && priority !== 'All') {
    sql += ' AND LOWER(priority) = LOWER(?)';
    params.push(priority);
  }

  if (search && search.trim()) {
    sql += ' AND (title LIKE ? OR description LIKE ?)';
    const term = `%${search.trim()}%`;
    params.push(term, term);
  }

  sql += ' ORDER BY CASE WHEN status = ? THEN 1 ELSE 0 END, remind_at ASC;';
  params.push('completed');

  const stmt = db.prepare(sql);
  const rows = stmt.all(...params) as unknown as Reminder[];
  return rows;
}

export function getReminderById(id: string): Reminder | null {
  const db = getDb();
  const stmt = db.prepare('SELECT * FROM reminders WHERE id = ?;');
  const row = stmt.get(id) as unknown as Reminder | undefined;
  return row ?? null;
}

export function createReminder(data: {
  title: string;
  remind_at: string;
  description?: string;
  category?: 'General' | 'Work' | 'Personal' | 'Health' | 'Finance';
  priority?: 'Low' | 'Medium' | 'High' | 'Urgent';
  recurring?: 'none' | 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly';
}): Reminder {
  const db = getDb();
  const id = `rem_${Math.random().toString(36).substring(2, 12)}`;
  const nowStr = getIstNowString();

  const title = data.title.trim();
  const description = (data.description || '').trim();
  const remind_at = data.remind_at;
  const category = data.category || 'General';
  const priority = data.priority || 'Medium';
  const recurring = data.recurring || 'none';

  const stmt = db.prepare(`
    INSERT INTO reminders (
      id, title, description, remind_at, category, priority,
      recurring, status, snooze_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?);
  `);

  stmt.run(id, title, description, remind_at, category, priority, recurring, nowStr, nowStr);
  const created = getReminderById(id);
  if (!created) {
    throw new Error('Failed to create reminder');
  }
  return created;
}

export function updateReminder(
  id: string,
  data: Partial<Omit<Reminder, 'id' | 'created_at' | 'updated_at'>>
): Reminder | null {
  const existing = getReminderById(id);
  if (!existing) return null;

  const db = getDb();
  const nowStr = getIstNowString();

  const updates: string[] = [];
  const params: (string | number | null)[] = [];

  for (const [key, val] of Object.entries(data)) {
    if (val !== undefined) {
      updates.push(`${key} = ?`);
      params.push(val);
    }
  }

  updates.push('updated_at = ?');
  params.push(nowStr);
  params.push(id);

  const sql = `UPDATE reminders SET ${updates.join(', ')} WHERE id = ?;`;
  db.prepare(sql).run(...params);

  return getReminderById(id);
}

export function snoozeReminder(id: string, minutes: number = 10): Reminder | null {
  const existing = getReminderById(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset);
  const snoozedDate = new Date(istNow.getTime() + minutes * 60 * 1000);
  const snoozedStr = snoozedDate.toISOString().replace('Z', '+05:30');
  const nowStr = istNow.toISOString().replace('Z', '+05:30');

  const stmt = db.prepare(`
    UPDATE reminders
    SET remind_at = ?, status = 'snoozed', snooze_count = snooze_count + 1, updated_at = ?
    WHERE id = ?;
  `);

  stmt.run(snoozedStr, nowStr, id);
  return getReminderById(id);
}

export function completeReminder(id: string): Reminder | null {
  const existing = getReminderById(id);
  if (!existing) return null;

  const db = getDb();
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset);
  const nowStr = istNow.toISOString().replace('Z', '+05:30');

  if (existing.recurring && existing.recurring !== 'none') {
    // Advance next occurrence
    const currentRemind = new Date(existing.remind_at);
    const nextDate = new Date(currentRemind.getTime());

    while (nextDate <= istNow) {
      if (existing.recurring === 'daily') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      } else if (existing.recurring === 'weekdays') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 1);
        while (nextDate.getUTCDay() === 0 || nextDate.getUTCDay() === 6) {
          nextDate.setUTCDate(nextDate.getUTCDate() + 1);
        }
      } else if (existing.recurring === 'weekends') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 1);
        while (nextDate.getUTCDay() !== 0 && nextDate.getUTCDay() !== 6) {
          nextDate.setUTCDate(nextDate.getUTCDate() + 1);
        }
      } else if (existing.recurring === 'weekly') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 7);
      } else if (existing.recurring === 'monthly') {
        nextDate.setUTCMonth(nextDate.getUTCMonth() + 1);
      } else {
        break;
      }
    }

    const nextStr = nextDate.toISOString().replace('Z', '+05:30');
    const stmt = db.prepare(`
      UPDATE reminders
      SET remind_at = ?, status = 'pending', snooze_count = 0, last_notified_at = NULL, updated_at = ?
      WHERE id = ?;
    `);
    stmt.run(nextStr, nowStr, id);
  } else {
    const stmt = db.prepare(`
      UPDATE reminders
      SET status = 'completed', updated_at = ?
      WHERE id = ?;
    `);
    stmt.run(nowStr, id);
  }

  return getReminderById(id);
}

export function deleteReminder(id: string): boolean {
  const db = getDb();
  const stmt = db.prepare('DELETE FROM reminders WHERE id = ?;');
  const result = stmt.run(id);
  return (result.changes ?? 0) > 0;
}
