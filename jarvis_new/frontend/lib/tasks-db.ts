import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getDbPath, getIstNowString } from './reminders-db';

export interface Project {
  id: string;
  name: string;
  description: string;
  color: string;
  created_at: string;
  updated_at: string;
  total_tasks?: number;
  completed_tasks?: number;
  progress_pct?: number;
}

export interface Subtask {
  id: string;
  task_id: string;
  title: string;
  is_completed: number;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  project_id: string | null;
  project_name?: string | null;
  project_color?: string | null;
  category: 'Coding' | 'Study' | 'Work' | 'Health' | 'Finance' | 'Personal' | 'General';
  priority: 'Low' | 'Medium' | 'High' | 'Urgent';
  status: 'pending' | 'in_progress' | 'completed';
  due_date: string | null;
  reminder_id: string | null;
  recurring: 'none' | 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly';
  is_archived: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  subtasks?: Subtask[];
  subtasks_count?: number;
  subtasks_completed?: number;
  progress_pct?: number;
  is_overdue?: boolean;
}

export type TaskView = 'all' | 'today' | 'upcoming' | 'overdue' | 'completed' | 'pending';

export interface ProductivityStats {
  active_tasks: number;
  completed_today: number;
  completed_past_week: number;
  overdue_count: number;
  total_tasks: number;
  completion_rate_pct: number;
  priority_suggestions: {
    id: string;
    title: string;
    priority: string;
    due_date: string | null;
    project_name: string | null;
    reason: string;
  }[];
  projects_summary: Project[];
}

let dbTasksInstance: DatabaseSync | null = null;

export function getTasksDb(): DatabaseSync {
  if (dbTasksInstance) {
    return dbTasksInstance;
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
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT DEFAULT '',
      color TEXT DEFAULT '#00f0ff',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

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

    CREATE TABLE IF NOT EXISTS subtasks (
      id TEXT PRIMARY KEY,
      task_id TEXT NOT NULL,
      title TEXT NOT NULL,
      is_completed INTEGER DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (task_id) REFERENCES tasks(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_due_date ON tasks(due_date);
    CREATE INDEX IF NOT EXISTS idx_tasks_status ON tasks(status);
    CREATE INDEX IF NOT EXISTS idx_tasks_project_id ON tasks(project_id);
    CREATE INDEX IF NOT EXISTS idx_tasks_is_archived ON tasks(is_archived);
    CREATE INDEX IF NOT EXISTS idx_subtasks_task_id ON subtasks(task_id);
  `);

  dbTasksInstance = db;
  return db;
}

// ---------------- PROJECTS ----------------

export function listProjects(): Project[] {
  const db = getTasksDb();
  const stmt = db.prepare('SELECT id FROM projects ORDER BY name ASC;');
  const rows = stmt.all() as { id: string }[];
  return rows.map((r) => getProject(r.id)).filter(Boolean) as Project[];
}

export function getProject(id: string): Project | null {
  const db = getTasksDb();
  const stmt = db.prepare('SELECT * FROM projects WHERE id = ?;');
  const proj = stmt.get(id) as unknown as Project | undefined;
  if (!proj) return null;

  const totalStmt = db.prepare(
    'SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND is_archived = 0;'
  );
  const totalRes = totalStmt.get(id) as { count: number };
  const completedStmt = db.prepare(
    "SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND status = 'completed' AND is_archived = 0;"
  );
  const completedRes = completedStmt.get(id) as { count: number };

  const total = totalRes?.count ?? 0;
  const completed = completedRes?.count ?? 0;

  return {
    ...proj,
    total_tasks: total,
    completed_tasks: completed,
    progress_pct: total > 0 ? Math.round((completed / total) * 100) : 0,
  };
}

export function createProject(data: {
  name: string;
  description?: string;
  color?: string;
}): Project {
  const db = getTasksDb();
  const cleanName = data.name.trim();

  // Check if exists
  const checkStmt = db.prepare('SELECT id FROM projects WHERE LOWER(name) = LOWER(?);');
  const existing = checkStmt.get(cleanName) as { id: string } | undefined;
  if (existing) {
    const p = getProject(existing.id);
    if (p) return p;
  }

  const id = `proj_${Math.random().toString(36).substring(2, 10)}`;
  const nowStr = getIstNowString();
  const description = (data.description || '').trim();
  const color = data.color || '#00f0ff';

  const stmt = db.prepare(`
    INSERT INTO projects (id, name, description, color, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?);
  `);
  stmt.run(id, cleanName, description, color, nowStr, nowStr);

  const created = getProject(id);
  if (!created) throw new Error('Failed to create project');
  return created;
}

export function deleteProject(id: string): boolean {
  const db = getTasksDb();
  const stmt = db.prepare('DELETE FROM projects WHERE id = ?;');
  const res = stmt.run(id);
  return (res.changes ?? 0) > 0;
}

// ---------------- TASKS ----------------

export function getTask(id: string): Task | null {
  const db = getTasksDb();
  const stmt = db.prepare(`
    SELECT t.*, p.name as project_name, p.color as project_color
    FROM tasks t
    LEFT JOIN projects p ON t.project_id = p.id
    WHERE t.id = ?;
  `);
  const task = stmt.get(id) as unknown as Task | undefined;
  if (!task) return null;

  // Subtasks
  const stStmt = db.prepare('SELECT * FROM subtasks WHERE task_id = ? ORDER BY created_at ASC;');
  const subtasks = stStmt.all(id) as unknown as Subtask[];
  task.subtasks = subtasks;

  const totalSt = subtasks.length;
  const completedSt = subtasks.filter((s) => s.is_completed === 1).length;
  task.subtasks_count = totalSt;
  task.subtasks_completed = completedSt;
  task.progress_pct =
    task.status === 'completed' ? 100 : totalSt > 0 ? Math.round((completedSt / totalSt) * 100) : 0;

  // Overdue calculation in IST
  task.is_overdue = false;
  if (task.due_date && task.status !== 'completed') {
    const dueTime = new Date(task.due_date).getTime();
    const nowTime = Date.now();
    task.is_overdue = dueTime < nowTime;
  }

  return task;
}

export function listTasks(options: {
  view?: TaskView;
  project_id?: string;
  category?: string;
  priority?: string;
  search?: string;
  is_archived?: boolean;
  sort_by?: 'due_date' | 'priority' | 'title' | 'created_at';
  sort_order?: 'asc' | 'desc';
}): Task[] {
  const db = getTasksDb();
  const {
    view = 'all',
    project_id,
    category,
    priority,
    search,
    is_archived = false,
    sort_by = 'due_date',
    sort_order = 'asc',
  } = options;

  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset);
  const nowStr = istNow.toISOString().replace('Z', '+05:30');

  const year = istNow.getUTCFullYear();
  const month = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istNow.getUTCDate()).padStart(2, '0');
  const todayStart = `${year}-${month}-${day}T00:00:00.000+05:30`;
  const todayEnd = `${year}-${month}-${day}T23:59:59.999+05:30`;

  let sql = 'SELECT id FROM tasks WHERE is_archived = ?';
  const params: (string | number)[] = [is_archived ? 1 : 0];

  if (view === 'today') {
    sql += ' AND status != ? AND due_date IS NOT NULL AND due_date >= ? AND due_date <= ?';
    params.push('completed', todayStart, todayEnd);
  } else if (view === 'upcoming') {
    sql += ' AND status != ? AND due_date IS NOT NULL AND due_date > ?';
    params.push('completed', nowStr);
  } else if (view === 'overdue') {
    sql += ' AND status != ? AND due_date IS NOT NULL AND due_date < ?';
    params.push('completed', nowStr);
  } else if (view === 'completed') {
    sql += ' AND status = ?';
    params.push('completed');
  } else if (view === 'pending') {
    sql += " AND status IN ('pending', 'in_progress')";
  }

  if (project_id && project_id !== 'all') {
    sql += ' AND project_id = ?';
    params.push(project_id);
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

  // Sorting
  let orderCol = 'due_date';
  if (sort_by === 'priority') {
    orderCol = `
      CASE priority
        WHEN 'Urgent' THEN 1
        WHEN 'High' THEN 2
        WHEN 'Medium' THEN 3
        WHEN 'Low' THEN 4
        ELSE 5
      END
    `;
  } else if (sort_by === 'title') {
    orderCol = 'title';
  } else if (sort_by === 'created_at') {
    orderCol = 'created_at';
  }

  const dir = sort_order === 'desc' ? 'DESC' : 'ASC';
  sql += ` ORDER BY CASE WHEN status = 'completed' THEN 1 ELSE 0 END, ${orderCol} ${dir};`;

  const stmt = db.prepare(sql);
  const rows = stmt.all(...params) as { id: string }[];
  return rows.map((r) => getTask(r.id)).filter(Boolean) as Task[];
}

export function createTask(data: {
  title: string;
  description?: string;
  project_id?: string | null;
  project_name?: string;
  category?: Task['category'];
  priority?: Task['priority'];
  due_date?: string | null;
  recurring?: Task['recurring'];
  subtasks?: string[];
  create_reminder?: boolean;
  reminder_time?: string;
}): Task {
  const db = getTasksDb();
  const id = `task_${Math.random().toString(36).substring(2, 12)}`;
  const nowStr = getIstNowString();

  let finalProjectId = data.project_id || null;
  if (!finalProjectId && data.project_name && data.project_name.trim()) {
    const proj = createProject({ name: data.project_name.trim() });
    finalProjectId = proj.id;
  }

  const title = data.title.trim();
  const description = (data.description || '').trim();
  const category = data.category || 'General';
  const priority = data.priority || 'Medium';
  const due_date = data.due_date || null;
  const recurring = data.recurring || 'none';

  let reminder_id: string | null = null;

  // Integrated Reminder Creation if requested
  if (data.create_reminder && (due_date || data.reminder_time)) {
    const targetRemindAt = data.reminder_time || due_date;
    if (targetRemindAt) {
      try {
        const remId = `rem_${Math.random().toString(36).substring(2, 12)}`;
        const remStmt = db.prepare(`
          INSERT INTO reminders (
            id, title, description, remind_at, category, priority,
            recurring, status, snooze_count, created_at, updated_at, task_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?);
        `);
        remStmt.run(
          remId,
          `Task Deadline: ${title}`,
          description ? `Task: ${description}` : 'Scheduled task deadline',
          targetRemindAt,
          category,
          priority,
          recurring,
          nowStr,
          nowStr,
          id
        );
        reminder_id = remId;
      } catch (err) {
        console.error('Failed to create linked reminder for task:', err);
      }
    }
  }

  const stmt = db.prepare(`
    INSERT INTO tasks (
      id, title, description, project_id, category, priority,
      status, due_date, reminder_id, recurring, is_archived,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, ?, ?);
  `);
  stmt.run(
    id,
    title,
    description,
    finalProjectId,
    category,
    priority,
    due_date,
    reminder_id,
    recurring,
    nowStr,
    nowStr
  );

  // Subtasks
  if (data.subtasks && Array.isArray(data.subtasks)) {
    for (const stTitle of data.subtasks) {
      if (stTitle && stTitle.trim()) {
        addSubtask(id, stTitle.trim());
      }
    }
  }

  const created = getTask(id);
  if (!created) throw new Error('Failed to create task');
  return created;
}

export function updateTask(
  id: string,
  data: Partial<Omit<Task, 'id' | 'created_at' | 'updated_at' | 'subtasks'>>
): Task | null {
  const existing = getTask(id);
  if (!existing) return null;

  const db = getTasksDb();
  const nowStr = getIstNowString();
  const updates: string[] = [];
  const params: (string | number | null)[] = [];

  for (const [key, val] of Object.entries(data)) {
    if (
      val !== undefined &&
      key !== 'is_overdue' &&
      key !== 'subtasks_count' &&
      key !== 'subtasks_completed' &&
      key !== 'progress_pct' &&
      key !== 'project_name' &&
      key !== 'project_color'
    ) {
      updates.push(`${key} = ?`);
      const dbVal = typeof val === 'boolean' ? (val ? 1 : 0) : (val as string | number | null);
      params.push(dbVal);
    }
  }

  if (updates.length === 0) return existing;

  updates.push('updated_at = ?');
  params.push(nowStr);
  params.push(id);

  const sql = `UPDATE tasks SET ${updates.join(', ')} WHERE id = ?;`;
  db.prepare(sql).run(...params);

  return getTask(id);
}

export function completeTask(id: string): Task | null {
  const existing = getTask(id);
  if (!existing) return null;

  const db = getTasksDb();
  const nowStr = getIstNowString();

  // 1. Complete subtasks
  db.prepare('UPDATE subtasks SET is_completed = 1, updated_at = ? WHERE task_id = ?;').run(
    nowStr,
    id
  );

  // 2. Complete task
  db.prepare(
    "UPDATE tasks SET status = 'completed', completed_at = ?, updated_at = ? WHERE id = ?;"
  ).run(nowStr, nowStr, id);

  // 3. Complete linked reminder so duplicate alarm doesn't fire
  if (existing.reminder_id) {
    try {
      db.prepare("UPDATE reminders SET status = 'completed', updated_at = ? WHERE id = ?;").run(
        nowStr,
        existing.reminder_id
      );
    } catch {
      // ignore
    }
  }

  // 4. Recurring tasks advancement
  if (existing.recurring && existing.recurring !== 'none' && existing.due_date) {
    try {
      const currentDue = new Date(existing.due_date);
      const nextDate = new Date(currentDue.getTime());
      if (existing.recurring === 'daily') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 1);
      } else if (existing.recurring === 'weekdays') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 1);
        while (nextDate.getUTCDay() === 0 || nextDate.getUTCDay() === 6) {
          nextDate.setUTCDate(nextDate.getUTCDate() + 1);
        }
      } else if (existing.recurring === 'weekly') {
        nextDate.setUTCDate(nextDate.getUTCDate() + 7);
      } else if (existing.recurring === 'monthly') {
        nextDate.setUTCMonth(nextDate.getUTCMonth() + 1);
      }
      const nextDueStr = nextDate.toISOString().replace('Z', '+05:30');

      createTask({
        title: existing.title,
        description: existing.description,
        project_id: existing.project_id,
        category: existing.category,
        priority: existing.priority,
        due_date: nextDueStr,
        recurring: existing.recurring,
        subtasks: existing.subtasks?.map((st) => st.title) || [],
        create_reminder: true,
      });
    } catch (err) {
      console.error('Failed scheduling next recurring task:', err);
    }
  }

  return getTask(id);
}

export function archiveTask(id: string, is_archived: boolean = true): Task | null {
  return updateTask(id, { is_archived: is_archived ? 1 : 0 });
}

export function deleteTask(id: string): boolean {
  const task = getTask(id);
  if (!task) return false;

  const db = getTasksDb();

  // If reminder attached, delete it
  if (task.reminder_id) {
    try {
      db.prepare('DELETE FROM reminders WHERE id = ?;').run(task.reminder_id);
    } catch {
      // ignore
    }
  }

  const stmt = db.prepare('DELETE FROM tasks WHERE id = ?;');
  const res = stmt.run(id);
  return (res.changes ?? 0) > 0;
}

// ---------------- SUBTASKS ----------------

export function addSubtask(taskId: string, title: string): Subtask | null {
  const db = getTasksDb();
  const id = `sub_${Math.random().toString(36).substring(2, 10)}`;
  const nowStr = getIstNowString();

  const stmt = db.prepare(`
    INSERT INTO subtasks (id, task_id, title, is_completed, created_at, updated_at)
    VALUES (?, ?, ?, 0, ?, ?);
  `);
  stmt.run(id, taskId, title.trim(), nowStr, nowStr);

  const getStmt = db.prepare('SELECT * FROM subtasks WHERE id = ?;');
  return (getStmt.get(id) as unknown as Subtask) || null;
}

export function toggleSubtask(subtaskId: string, is_completed?: boolean): Subtask | null {
  const db = getTasksDb();
  const getStmt = db.prepare('SELECT * FROM subtasks WHERE id = ?;');
  const existing = getStmt.get(subtaskId) as unknown as Subtask | undefined;
  if (!existing) return null;

  const newStatus =
    is_completed !== undefined ? (is_completed ? 1 : 0) : existing.is_completed === 1 ? 0 : 1;
  const nowStr = getIstNowString();

  db.prepare('UPDATE subtasks SET is_completed = ?, updated_at = ? WHERE id = ?;').run(
    newStatus,
    nowStr,
    subtaskId
  );

  return (getStmt.get(subtaskId) as unknown as Subtask) || null;
}

export function deleteSubtask(subtaskId: string): boolean {
  const db = getTasksDb();
  const res = db.prepare('DELETE FROM subtasks WHERE id = ?;').run(subtaskId);
  return (res.changes ?? 0) > 0;
}

// ---------------- PRODUCTIVITY STATS ----------------

export function getProductivityStats(): ProductivityStats {
  const db = getTasksDb();
  const now = new Date();
  const istOffset = 5.5 * 60 * 60 * 1000;
  const istNow = new Date(now.getTime() + istOffset);
  const nowStr = istNow.toISOString().replace('Z', '+05:30');

  const year = istNow.getUTCFullYear();
  const month = String(istNow.getUTCMonth() + 1).padStart(2, '0');
  const day = String(istNow.getUTCDate()).padStart(2, '0');
  const todayStart = `${year}-${month}-${day}T00:00:00.000+05:30`;

  const weekAgo = new Date(istNow.getTime() - 7 * 24 * 60 * 60 * 1000);
  const weekAgoStr = weekAgo.toISOString().replace('Z', '+05:30');

  const activeRes = db
    .prepare(
      "SELECT COUNT(*) as count FROM tasks WHERE is_archived = 0 AND status IN ('pending', 'in_progress');"
    )
    .get() as { count: number };

  const todayRes = db
    .prepare(
      "SELECT COUNT(*) as count FROM tasks WHERE is_archived = 0 AND status = 'completed' AND completed_at >= ?;"
    )
    .get(todayStart) as { count: number };

  const weekRes = db
    .prepare(
      "SELECT COUNT(*) as count FROM tasks WHERE is_archived = 0 AND status = 'completed' AND completed_at >= ?;"
    )
    .get(weekAgoStr) as { count: number };

  const overdueRes = db
    .prepare(
      "SELECT COUNT(*) as count FROM tasks WHERE is_archived = 0 AND status != 'completed' AND due_date IS NOT NULL AND due_date < ?;"
    )
    .get(nowStr) as { count: number };

  const totalRes = db
    .prepare('SELECT COUNT(*) as count FROM tasks WHERE is_archived = 0;')
    .get() as { count: number };

  const activeCount = activeRes?.count ?? 0;
  const completedToday = todayRes?.count ?? 0;
  const completedPastWeek = weekRes?.count ?? 0;
  const overdueCount = overdueRes?.count ?? 0;
  const totalTasks = totalRes?.count ?? 0;

  const completionRate =
    activeCount + completedToday > 0
      ? Math.round((completedToday / (activeCount + completedToday)) * 100)
      : 100;

  // Priority suggestions
  const overdueTasks = listTasks({ view: 'overdue' });
  const todayTasks = listTasks({ view: 'today' });
  const urgentTasks = listTasks({ view: 'pending', priority: 'Urgent' });

  const seen = new Set<string>();
  const prioritySuggestions: ProductivityStats['priority_suggestions'] = [];

  for (const t of [...overdueTasks, ...urgentTasks, ...todayTasks]) {
    if (!seen.has(t.id) && t.status !== 'completed') {
      seen.add(t.id);
      prioritySuggestions.push({
        id: t.id,
        title: t.title,
        priority: t.priority,
        due_date: t.due_date,
        project_name: t.project_name || null,
        reason: t.is_overdue
          ? 'Overdue deadline'
          : t.priority === 'Urgent'
            ? 'Urgent priority'
            : 'Due today',
      });
    }
  }

  return {
    active_tasks: activeCount,
    completed_today: completedToday,
    completed_past_week: completedPastWeek,
    overdue_count: overdueCount,
    total_tasks: totalTasks,
    completion_rate_pct: completionRate,
    priority_suggestions: prioritySuggestions.slice(0, 5),
    projects_summary: listProjects(),
  };
}
