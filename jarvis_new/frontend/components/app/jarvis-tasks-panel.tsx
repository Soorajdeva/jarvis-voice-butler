'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpDown,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit2,
  FolderPlus,
  Layers,
  ListTodo,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/shadcn/utils';
import { type ProductivityStats, type Project, type Task, type TaskView } from '@/lib/tasks-db';

export interface JarvisTasksPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onActionSound?: (type: 'directive' | 'success' | 'error' | 'click') => void;
  className?: string;
}

const CATEGORIES = [
  'All',
  'Coding',
  'Study',
  'Work',
  'Health',
  'Finance',
  'Personal',
  'General',
] as const;
const PRIORITIES = ['All', 'Urgent', 'High', 'Medium', 'Low'] as const;
const PROJECT_COLORS = ['#00f0ff', '#10b981', '#a855f7', '#f59e0b', '#ef4444', '#3b82f6'];

export function JarvisTasksPanel({
  isOpen,
  onClose,
  onActionSound,
  className,
}: JarvisTasksPanelProps) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [stats, setStats] = useState<ProductivityStats | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Active filters & views
  const [activeTab, setActiveTab] = useState<TaskView | 'projects'>('today');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedProject, setSelectedProject] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedPriority, setSelectedPriority] = useState<string>('All');
  const [sortBy, setSortBy] = useState<'due_date' | 'priority' | 'title' | 'created_at'>(
    'due_date'
  );
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Expanded subtasks accordions by task id
  const [expandedSubtasks, setExpandedSubtasks] = useState<Record<string, boolean>>({});
  const [newSubtaskInputs, setNewSubtaskInputs] = useState<Record<string, string>>({});

  // Show priority briefing modal / card
  const [showBriefing, setShowBriefing] = useState<boolean>(false);

  // Modal: New/Edit Task
  const [isTaskModalOpen, setIsTaskModalOpen] = useState<boolean>(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formProjectId, setFormProjectId] = useState<string>('');
  const [formNewProjectName, setFormNewProjectName] = useState('');
  const [formCategory, setFormCategory] = useState<Task['category']>('General');
  const [formPriority, setFormPriority] = useState<Task['priority']>('Medium');
  const [formDateTime, setFormDateTime] = useState('');
  const [formRecurring, setFormRecurring] = useState<Task['recurring']>('none');
  const [formSubtasks, setFormSubtasks] = useState<string[]>([]);
  const [formSubtaskInput, setFormSubtaskInput] = useState('');
  const [formCreateReminder, setFormCreateReminder] = useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modal: New Project
  const [isProjectModalOpen, setIsProjectModalOpen] = useState<boolean>(false);
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projColor, setProjColor] = useState('#00f0ff');

  // Delete confirmation state
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null);

  // Fetch Tasks and stats
  const fetchTasks = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (activeTab !== 'all' && activeTab !== 'projects') params.set('view', activeTab);
      if (selectedProject !== 'all') params.set('project_id', selectedProject);
      if (selectedCategory !== 'All') params.set('category', selectedCategory);
      if (selectedPriority !== 'All') params.set('priority', selectedPriority);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());
      params.set('sort_by', sortBy);
      params.set('sort_order', sortOrder);

      const [tasksRes, statsRes, projRes] = await Promise.all([
        fetch(`/api/tasks?${params.toString()}`),
        fetch('/api/tasks/stats'),
        fetch('/api/projects'),
      ]);

      if (tasksRes.ok) {
        const data = await tasksRes.json();
        if (data.ok && Array.isArray(data.tasks)) setTasks(data.tasks);
      }
      if (statsRes.ok) {
        const data = await statsRes.json();
        if (data.ok && data.stats) setStats(data.stats);
      }
      if (projRes.ok) {
        const data = await projRes.json();
        if (data.ok && Array.isArray(data.projects)) setProjects(data.projects);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [
    activeTab,
    selectedProject,
    selectedCategory,
    selectedPriority,
    searchQuery,
    sortBy,
    sortOrder,
  ]);

  useEffect(() => {
    if (isOpen) {
      fetchTasks();
    }
  }, [isOpen, fetchTasks]);

  // Open Create Task Modal
  const handleOpenCreateTask = () => {
    setEditingTask(null);
    setFormTitle('');
    setFormDescription('');
    setFormProjectId(selectedProject !== 'all' ? selectedProject : '');
    setFormNewProjectName('');
    setFormCategory('General');
    setFormPriority('Medium');
    setFormRecurring('none');
    setFormSubtasks([]);
    setFormSubtaskInput('');
    setFormCreateReminder(true);

    const d = new Date();
    d.setHours(d.getHours() + 2);
    d.setMinutes(0);
    const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setFormDateTime(localIso);

    setIsTaskModalOpen(true);
    onActionSound?.('directive');
  };

  // Open Edit Task Modal
  const handleOpenEditTask = (task: Task) => {
    setEditingTask(task);
    setFormTitle(task.title);
    setFormDescription(task.description || '');
    setFormProjectId(task.project_id || '');
    setFormNewProjectName('');
    setFormCategory(task.category);
    setFormPriority(task.priority);
    setFormRecurring(task.recurring);
    setFormSubtasks(task.subtasks?.map((s) => s.title) || []);
    setFormSubtaskInput('');
    setFormCreateReminder(Boolean(task.reminder_id));

    if (task.due_date) {
      try {
        const d = new Date(task.due_date);
        const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
          .toISOString()
          .slice(0, 16);
        setFormDateTime(localIso);
      } catch {
        setFormDateTime('');
      }
    } else {
      setFormDateTime('');
    }

    setIsTaskModalOpen(true);
    onActionSound?.('directive');
  };

  // Save Task
  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) return;

    setIsSubmitting(true);
    try {
      const dueIso = formDateTime ? new Date(formDateTime).toISOString() : null;

      if (editingTask) {
        const res = await fetch(`/api/tasks/${editingTask.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formTitle.trim(),
            description: formDescription.trim(),
            project_id: formProjectId || null,
            category: formCategory,
            priority: formPriority,
            due_date: dueIso,
            recurring: formRecurring,
          }),
        });
        if (!res.ok) throw new Error('Failed to update task');
      } else {
        const res = await fetch('/api/tasks', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formTitle.trim(),
            description: formDescription.trim(),
            project_id: formProjectId || null,
            project_name: formNewProjectName.trim() || undefined,
            category: formCategory,
            priority: formPriority,
            due_date: dueIso,
            recurring: formRecurring,
            subtasks: formSubtasks,
            create_reminder: formCreateReminder,
          }),
        });
        if (!res.ok) throw new Error('Failed to create task');
      }

      onActionSound?.('success');
      setIsTaskModalOpen(false);
      fetchTasks();
    } catch (err: unknown) {
      console.error(err);
      onActionSound?.('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Toggle Task Completed
  const handleToggleTaskComplete = async (task: Task) => {
    try {
      const isCurrentlyCompleted = task.status === 'completed';
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: isCurrentlyCompleted ? 'edit' : 'complete',
          status: isCurrentlyCompleted ? 'pending' : 'completed',
        }),
      });
      if (res.ok) {
        onActionSound?.(isCurrentlyCompleted ? 'click' : 'success');
        fetchTasks();
      }
    } catch (err) {
      console.error('Failed toggling task complete:', err);
    }
  };

  // Toggle Subtask Checkbox
  const handleToggleSubtask = async (taskId: string, subtaskId: string, currentStatus: number) => {
    try {
      const res = await fetch(`/api/tasks/${taskId}/subtasks`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subtask_id: subtaskId,
          is_completed: currentStatus !== 1,
        }),
      });
      if (res.ok) {
        onActionSound?.('click');
        fetchTasks();
      }
    } catch (err) {
      console.error('Failed toggling subtask:', err);
    }
  };

  // Add Inline Subtask
  const handleAddInlineSubtask = async (taskId: string) => {
    const title = newSubtaskInputs[taskId]?.trim();
    if (!title) return;

    try {
      const res = await fetch(`/api/tasks/${taskId}/subtasks`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (res.ok) {
        setNewSubtaskInputs((prev) => ({ ...prev, [taskId]: '' }));
        onActionSound?.('click');
        fetchTasks();
      }
    } catch (err) {
      console.error('Failed adding subtask:', err);
    }
  };

  // Delete Task
  const handleDeleteTask = async (taskId: string) => {
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: 'DELETE' });
      if (res.ok) {
        setDeletingTaskId(null);
        onActionSound?.('directive');
        fetchTasks();
      }
    } catch (err) {
      console.error('Failed deleting task:', err);
    }
  };

  // Create Project
  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projName.trim()) return;

    try {
      const res = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: projName.trim(),
          description: projDesc.trim(),
          color: projColor,
        }),
      });
      if (res.ok) {
        setIsProjectModalOpen(false);
        setProjName('');
        setProjDesc('');
        onActionSound?.('success');
        fetchTasks();
      }
    } catch (err) {
      console.error('Failed creating project:', err);
    }
  };

  // Delete Project
  const handleDeleteProject = async (projectId: string) => {
    try {
      const res = await fetch(`/api/projects?id=${projectId}`, { method: 'DELETE' });
      if (res.ok) {
        onActionSound?.('directive');
        fetchTasks();
      }
    } catch (err) {
      console.error('Failed deleting project:', err);
    }
  };

  // Date format helper
  const formatDeadline = (isoString: string | null) => {
    if (!isoString) return 'No deadline';
    try {
      const d = new Date(isoString);
      return (
        d.toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
          hour12: true,
        }) +
        ' · ' +
        d.toLocaleDateString([], {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        })
      );
    } catch {
      return isoString;
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={cn(
        'fixed inset-y-0 right-0 z-50 flex w-full max-w-2xl flex-col bg-slate-950/95 shadow-2xl backdrop-blur-2xl transition-all duration-300 md:border-l md:border-cyan-500/20',
        className
      )}
    >
      {/* 1. Header */}
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/40 text-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.25)]">
            <ListTodo className="size-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-mono text-sm font-bold tracking-wider text-cyan-400 drop-shadow-[0_0_8px_rgba(0,240,255,0.4)]">
                TASK PROTOCOL
              </h2>
              <span className="py-0.2 rounded border border-cyan-500/20 bg-cyan-950/60 px-1.5 font-mono text-[9px] font-semibold text-cyan-300/90">
                PRODUCTIVITY HUD
              </span>
            </div>
            <p className="font-mono text-[11px] text-slate-400">
              Autonomous Workspaces, Subtasks & Deadline Tracking
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Priority Briefing Trigger */}
          <button
            type="button"
            onClick={() => setShowBriefing((prev) => !prev)}
            title="Jarvis Priority Briefing"
            className={cn(
              'flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold transition',
              showBriefing
                ? 'border-amber-400/80 bg-amber-950/40 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.3)]'
                : 'border-slate-800 bg-slate-900/60 text-slate-300 hover:border-amber-400/50 hover:text-amber-300'
            )}
          >
            <Sparkles className="size-3.5 text-amber-400" />
            <span className="hidden sm:inline">BRIEFING</span>
          </button>

          <button
            type="button"
            onClick={handleOpenCreateTask}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-cyan-300 shadow-[0_0_10px_rgba(0,240,255,0.15)] transition-all hover:border-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-100"
          >
            <Plus className="size-3.5" />
            <span>NEW TASK</span>
          </button>

          <button
            type="button"
            onClick={() => setIsProjectModalOpen(true)}
            title="New Project Workspace"
            className="flex size-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 transition hover:border-cyan-500/30 hover:text-cyan-300"
          >
            <FolderPlus className="size-3.5" />
          </button>

          <button
            type="button"
            onClick={fetchTasks}
            title="Refresh tasks"
            disabled={loading}
            className="flex size-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 transition hover:border-cyan-500/30 hover:text-cyan-300"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin text-cyan-400')} />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/60 text-slate-400 transition hover:border-red-500/40 hover:text-red-300"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>

      {/* 2. Productivity Telemetry Ribbon */}
      {stats && (
        <div className="grid grid-cols-2 gap-2 border-b border-cyan-500/10 bg-slate-950/60 p-3 sm:grid-cols-4">
          <div className="flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/40 p-2">
            <div className="flex size-7 items-center justify-center rounded border border-cyan-500/30 bg-cyan-950/40 text-cyan-400">
              <Zap className="size-3.5" />
            </div>
            <div>
              <span className="font-mono text-sm font-bold text-slate-100">
                {stats.active_tasks}
              </span>
              <span className="block font-mono text-[9px] text-slate-400 uppercase">
                Active Tasks
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/40 p-2">
            <div className="flex size-7 items-center justify-center rounded border border-emerald-500/30 bg-emerald-950/40 text-emerald-400">
              <CheckCircle2 className="size-3.5" />
            </div>
            <div>
              <span className="font-mono text-sm font-bold text-slate-100">
                {stats.completed_today}
              </span>
              <span className="block font-mono text-[9px] text-slate-400 uppercase">
                Done Today
              </span>
            </div>
          </div>

          <div
            className={cn(
              'flex items-center gap-2.5 rounded-lg border p-2 transition',
              stats.overdue_count > 0
                ? 'border-red-500/40 bg-red-950/20 text-red-300 shadow-[0_0_10px_rgba(239,68,68,0.15)]'
                : 'border-slate-800/80 bg-slate-900/40 text-slate-400'
            )}
          >
            <div
              className={cn(
                'flex size-7 items-center justify-center rounded border',
                stats.overdue_count > 0
                  ? 'animate-pulse border-red-400 bg-red-950 text-red-400'
                  : 'border-slate-800 bg-slate-900 text-slate-500'
              )}
            >
              <AlertTriangle className="size-3.5" />
            </div>
            <div>
              <span className="font-mono text-sm font-bold text-slate-100">
                {stats.overdue_count}
              </span>
              <span className="block font-mono text-[9px] uppercase">Overdue</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/40 p-2">
            <div className="flex size-7 items-center justify-center rounded border border-cyan-500/30 bg-cyan-950/40 text-cyan-400">
              <TrendingUp className="size-3.5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="font-mono text-sm font-bold text-slate-100">
                  {stats.completion_rate_pct}%
                </span>
              </div>
              <span className="block font-mono text-[9px] text-slate-400 uppercase">
                Productivity
              </span>
            </div>
          </div>
        </div>
      )}

      {/* 3. Priority Recommendations Briefing Drawer */}
      {showBriefing && stats && (
        <div className="animate-in slide-in-from-top-2 border-b border-amber-500/30 bg-amber-950/20 p-4 transition-all">
          <div className="mb-2 flex items-center justify-between border-b border-amber-500/20 pb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="size-4 text-amber-400" />
              <h4 className="font-mono text-xs font-bold tracking-wider text-amber-300 uppercase">
                JARVIS PRIORITY RECOMMENDATIONS
              </h4>
            </div>
            <button
              type="button"
              onClick={() => setShowBriefing(false)}
              className="text-amber-400/60 hover:text-amber-200"
            >
              <X className="size-3.5" />
            </button>
          </div>

          {stats.priority_suggestions.length === 0 ? (
            <p className="font-mono text-xs text-slate-400">
              No pressing or overdue directives detected. You are operating at peak efficiency, sir.
            </p>
          ) : (
            <div className="space-y-1.5">
              {stats.priority_suggestions.map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center justify-between rounded-lg border border-amber-500/20 bg-slate-950/70 p-2 font-mono text-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="size-1.5 rounded-full bg-amber-400" />
                    <span className="truncate font-semibold text-slate-200">{rec.title}</span>
                    {rec.project_name && (
                      <span className="text-[10px] text-slate-500">[{rec.project_name}]</span>
                    )}
                  </div>
                  <span className="shrink-0 rounded bg-amber-950/80 px-1.5 py-0.5 text-[9px] text-amber-300">
                    {rec.reason}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Views Navigation Tabs */}
      <div className="flex overflow-x-auto border-b border-cyan-500/10 bg-slate-900/40 px-4">
        {(
          ['today', 'upcoming', 'overdue', 'completed', 'all', 'projects'] as (
            TaskView | 'projects'
          )[]
        ).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={cn(
              'relative shrink-0 px-4 py-2.5 font-mono text-xs font-semibold tracking-wider uppercase transition-all duration-150',
              activeTab === tab
                ? 'text-cyan-300 drop-shadow-[0_0_6px_rgba(0,240,255,0.4)]'
                : 'text-slate-500 hover:text-slate-300'
            )}
          >
            {tab}
            {activeTab === tab && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_8px_#00f0ff]" />
            )}
          </button>
        ))}
      </div>

      {/* 5. Filter & Search Controls Toolbar */}
      {activeTab !== 'projects' && (
        <div className="flex flex-col gap-2 border-b border-slate-800/80 bg-slate-950/40 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute top-2.5 left-3 size-3.5 text-slate-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks, descriptions..."
                className="w-full rounded-lg border border-slate-800 bg-slate-900/80 py-1.5 pr-3 pl-9 font-mono text-xs text-slate-200 placeholder-slate-500 transition focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
              />
            </div>

            {/* Project Filter Selector */}
            <select
              value={selectedProject}
              onChange={(e) => setSelectedProject(e.target.value)}
              className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs text-slate-300 focus:border-cyan-500/50 focus:outline-none"
            >
              <option value="all">All Projects</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            {/* Sort Field Selector */}
            <select
              value={sortBy}
              onChange={(e) =>
                setSortBy(e.target.value as 'due_date' | 'priority' | 'title' | 'created_at')
              }
              className="rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs text-slate-300 focus:border-cyan-500/50 focus:outline-none"
            >
              <option value="due_date">Sort: Deadline</option>
              <option value="priority">Sort: Priority</option>
              <option value="title">Sort: Title</option>
              <option value="created_at">Sort: Created</option>
            </select>

            {/* Sort Toggle */}
            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              title={`Sort order: ${sortOrder.toUpperCase()}`}
              className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/80 px-2.5 py-1.5 font-mono text-xs text-slate-400 hover:text-cyan-300"
            >
              <ArrowUpDown className="size-3" />
              <span className="uppercase">{sortOrder}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5 pt-0.5">
            {/* Category Chips */}
            <div className="flex flex-wrap items-center gap-1">
              <span className="mr-1 font-mono text-[10px] text-slate-500 uppercase">Cat:</span>
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={cn(
                    'rounded px-2 py-0.5 font-mono text-[10px] uppercase transition',
                    selectedCategory === cat
                      ? 'border border-cyan-500/40 bg-cyan-950/60 font-semibold text-cyan-300 shadow-[0_0_6px_rgba(0,240,255,0.2)]'
                      : 'border border-slate-800/60 bg-slate-900/40 text-slate-500 hover:text-slate-300'
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Priority Chips */}
            <div className="flex items-center gap-1">
              <span className="mr-1 font-mono text-[10px] text-slate-500 uppercase">Prio:</span>
              {PRIORITIES.map((prio) => (
                <button
                  key={prio}
                  type="button"
                  onClick={() => setSelectedPriority(prio)}
                  className={cn(
                    'rounded px-1.5 py-0.5 font-mono text-[10px] uppercase transition',
                    selectedPriority === prio
                      ? 'border border-cyan-500/40 bg-cyan-950/60 font-semibold text-cyan-300 shadow-[0_0_6px_rgba(0,240,255,0.2)]'
                      : 'border border-slate-800/60 bg-slate-900/40 text-slate-500 hover:text-slate-300'
                  )}
                >
                  {prio}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 6. Main List Area */}
      <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
        {loading && (
          <div className="flex flex-col items-center justify-center gap-2 py-12 text-slate-500">
            <Loader2 className="size-6 animate-spin text-cyan-400" />
            <span className="font-mono text-xs">Querying SQLite registry...</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-red-500/30 bg-red-950/20 p-3 font-mono text-xs text-red-400">
            <AlertCircle className="size-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* PROJECTS VIEW TAB */}
        {!loading && activeTab === 'projects' && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {projects.length === 0 ? (
              <div className="col-span-full py-16 text-center">
                <Layers className="mx-auto mb-2 size-8 text-slate-600" />
                <p className="font-mono text-xs text-slate-400">No project workspaces yet.</p>
              </div>
            ) : (
              projects.map((proj) => (
                <div
                  key={proj.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 transition hover:border-cyan-500/40"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className="size-3 rounded-full"
                        style={{ backgroundColor: proj.color }}
                      />
                      <h4 className="font-mono text-sm font-bold text-slate-100">{proj.name}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteProject(proj.id)}
                      className="text-slate-500 hover:text-red-400"
                      title="Delete project"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>

                  {proj.description && (
                    <p className="mt-1 line-clamp-2 font-mono text-xs text-slate-400">
                      {proj.description}
                    </p>
                  )}

                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="mb-1 flex items-center justify-between font-mono text-[11px] text-slate-400">
                      <span>Progress</span>
                      <span>
                        {proj.completed_tasks} / {proj.total_tasks} tasks ({proj.progress_pct}%)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-500 to-teal-400 transition-all duration-300"
                        style={{ width: `${proj.progress_pct || 0}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* TASKS VIEW TAB */}
        {!loading && activeTab !== 'projects' && tasks.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 text-slate-600 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]">
              <Calendar className="size-6" />
            </div>
            <p className="font-mono text-xs font-semibold tracking-wider text-slate-400 uppercase">
              No Tasks in this Pipeline
            </p>
            <p className="mt-1 max-w-xs font-mono text-[11px] text-slate-600">
              Say &quot;Jarvis, add a task to finish my Python project by Sunday&quot; or click
              &apos;+ NEW TASK&apos;.
            </p>
          </div>
        )}

        {!loading &&
          activeTab !== 'projects' &&
          tasks.map((task) => {
            const isCompleted = task.status === 'completed';
            const isOverdue = task.is_overdue;
            const subtasks = task.subtasks || [];
            const isExpanded = expandedSubtasks[task.id] || false;

            return (
              <div
                key={task.id}
                className={cn(
                  'group relative rounded-xl border p-3.5 transition-all duration-200',
                  isCompleted
                    ? 'border-slate-800/60 bg-slate-950/30 opacity-60'
                    : isOverdue
                      ? 'border-red-500/40 bg-red-950/10 shadow-[0_0_12px_rgba(239,68,68,0.1)]'
                      : 'border-slate-800 bg-slate-900/50 shadow-[0_2px_10px_rgba(0,0,0,0.3)] hover:border-cyan-500/40 hover:bg-slate-900/80'
                )}
              >
                <div className="flex items-start gap-3">
                  {/* Task Completion Checkbox */}
                  <button
                    type="button"
                    onClick={() => handleToggleTaskComplete(task)}
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border transition-all duration-150',
                      isCompleted
                        ? 'border-emerald-500/50 bg-emerald-950/80 text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                        : 'border-slate-700 bg-slate-800/80 text-transparent hover:border-cyan-400 hover:text-cyan-400/50'
                    )}
                  >
                    <Check className="size-3 stroke-[2.5]" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className={cn(
                          'truncate font-mono text-sm font-semibold',
                          isCompleted
                            ? 'text-slate-500 line-through'
                            : 'text-slate-100 group-hover:text-cyan-300'
                        )}
                      >
                        {task.title}
                      </h3>

                      {/* Priority Tag */}
                      <span
                        className={cn(
                          'py-0.2 shrink-0 rounded px-1.5 font-mono text-[9px] font-bold tracking-wider uppercase',
                          task.priority === 'Urgent'
                            ? 'border border-red-500/40 bg-red-950/50 text-red-400 shadow-[0_0_6px_rgba(239,68,68,0.3)]'
                            : task.priority === 'High'
                              ? 'border border-amber-500/40 bg-amber-950/50 text-amber-400'
                              : task.priority === 'Low'
                                ? 'border border-slate-700 bg-slate-800 text-slate-400'
                                : 'border border-cyan-500/30 bg-cyan-950/40 text-cyan-400'
                        )}
                      >
                        {task.priority}
                      </span>
                    </div>

                    {task.description && (
                      <p className="mt-1 line-clamp-2 font-mono text-xs text-slate-400">
                        {task.description}
                      </p>
                    )}

                    {/* Metadata chips */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                      {task.project_name && (
                        <span
                          className="flex items-center gap-1 rounded bg-slate-800/90 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300"
                          style={{
                            borderColor: task.project_color || '#00f0ff',
                          }}
                        >
                          <span
                            className="size-1.5 rounded-full"
                            style={{
                              backgroundColor: task.project_color || '#00f0ff',
                            }}
                          />
                          <span>{task.project_name}</span>
                        </span>
                      )}

                      {task.due_date && (
                        <div
                          className={cn(
                            'flex items-center gap-1 font-medium',
                            isOverdue && !isCompleted
                              ? 'font-semibold text-red-400'
                              : 'text-cyan-300/90'
                          )}
                        >
                          <Clock className="size-3" />
                          <span>{formatDeadline(task.due_date)}</span>
                        </div>
                      )}

                      {task.category && (
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {task.category}
                        </span>
                      )}

                      {task.recurring && task.recurring !== 'none' && (
                        <span className="flex items-center gap-1 rounded border border-cyan-500/20 bg-cyan-950/30 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          <Repeat className="size-2.5" />
                          <span>{task.recurring}</span>
                        </span>
                      )}

                      {task.reminder_id && (
                        <span className="flex items-center gap-1 rounded border border-cyan-500/30 bg-cyan-950/50 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          <Bell className="size-2.5 text-cyan-400" />
                          <span>Reminder</span>
                        </span>
                      )}

                      {/* Subtasks Progress Pill */}
                      {subtasks.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedSubtasks((prev) => ({
                              ...prev,
                              [task.id]: !prev[task.id],
                            }))
                          }
                          className="flex items-center gap-1 rounded bg-slate-800/60 px-1.5 py-0.5 text-[10px] text-slate-300 hover:text-cyan-200"
                        >
                          {isExpanded ? (
                            <ChevronDown className="size-3" />
                          ) : (
                            <ChevronRight className="size-3" />
                          )}
                          <span>
                            {task.subtasks_completed}/{task.subtasks_count} Subtasks (
                            {task.progress_pct}%)
                          </span>
                        </button>
                      )}
                    </div>

                    {/* Subtasks Expanded Drawer */}
                    {isExpanded && (
                      <div className="mt-3 space-y-1.5 rounded-lg border border-slate-800/80 bg-slate-950/60 p-2.5">
                        {subtasks.map((st) => (
                          <div
                            key={st.id}
                            className="flex items-center justify-between gap-2 font-mono text-xs"
                          >
                            <label className="flex cursor-pointer items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={st.is_completed === 1}
                                onChange={() =>
                                  handleToggleSubtask(task.id, st.id, st.is_completed)
                                }
                                className="size-3.5 rounded border-slate-700 bg-slate-900 text-cyan-500 focus:ring-0"
                              />
                              <span
                                className={cn(
                                  st.is_completed === 1
                                    ? 'text-slate-500 line-through'
                                    : 'text-slate-300'
                                )}
                              >
                                {st.title}
                              </span>
                            </label>
                          </div>
                        ))}

                        {/* Inline Subtask Input */}
                        <div className="flex items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={newSubtaskInputs[task.id] || ''}
                            onChange={(e) =>
                              setNewSubtaskInputs((prev) => ({
                                ...prev,
                                [task.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddInlineSubtask(task.id);
                              }
                            }}
                            placeholder="Add subtask..."
                            className="flex-1 rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[11px] text-slate-200 focus:border-cyan-500/50 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddInlineSubtask(task.id)}
                            className="rounded bg-cyan-950 px-2 py-1 font-mono text-[10px] text-cyan-300 hover:bg-cyan-900"
                          >
                            Add
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Actions Row */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-800/60 pt-2.5">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedSubtasks((prev) => ({
                            ...prev,
                            [task.id]: !prev[task.id],
                          }))
                        }
                        className="font-mono text-[10px] text-slate-500 hover:text-slate-300"
                      >
                        {isExpanded ? 'Hide Subtasks' : '+ Manage Subtasks'}
                      </button>

                      <div className="ml-auto flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditTask(task)}
                          className="flex size-7 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300"
                          title="Edit task"
                        >
                          <Edit2 className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingTaskId(task.id)}
                          className="flex size-7 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                          title="Delete task"
                        >
                          <Trash2 className="size-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
      </div>

      {/* 7. Delete Task Confirmation Dialog */}
      {deletingTaskId && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-sm rounded-xl border border-red-500/40 bg-slate-950 p-5 shadow-[0_0_25px_rgba(239,68,68,0.2)]">
            <h4 className="font-mono text-sm font-bold text-red-400">DELETE TASK DIRECTIVE</h4>
            <p className="mt-2 font-mono text-xs text-slate-300">
              Are you certain you wish to eliminate this task and its subtasks from the registry?
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeletingTaskId(null)}
                className="rounded-lg border border-slate-800 px-3 py-1.5 font-mono text-xs text-slate-400 hover:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => handleDeleteTask(deletingTaskId)}
                className="rounded-lg border border-red-500/40 bg-red-950/60 px-3 py-1.5 font-mono text-xs font-semibold text-red-300 hover:bg-red-950"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 8. New / Edit Task Modal */}
      {isTaskModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-slate-950 p-6 shadow-[0_0_30px_rgba(0,240,255,0.15)]">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-cyan-400" />
                <h3 className="font-mono text-sm font-bold tracking-wider text-cyan-300 uppercase">
                  {editingTask ? 'EDIT TASK DIRECTIVE' : 'NEW TASK DIRECTIVE'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsTaskModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTask} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Task Title *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Finish Python project, Deploy API"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Context, requirements, links..."
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Project Workspace
                  </label>
                  <select
                    value={formProjectId}
                    onChange={(e) => setFormProjectId(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
                  >
                    <option value="">(No Project / Standalone)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as Task['category'])}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Priority
                  </label>
                  <select
                    value={formPriority}
                    onChange={(e) => setFormPriority(e.target.value as Task['priority'])}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Deadline (IST)
                  </label>
                  <input
                    type="datetime-local"
                    value={formDateTime}
                    onChange={(e) => setFormDateTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:outline-none"
                  />
                </div>
              </div>

              {/* Subtasks Builder */}
              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Subtasks Checklist
                </label>
                <div className="mb-2 flex items-center gap-2">
                  <input
                    type="text"
                    value={formSubtaskInput}
                    onChange={(e) => setFormSubtaskInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (formSubtaskInput.trim()) {
                          setFormSubtasks((prev) => [...prev, formSubtaskInput.trim()]);
                          setFormSubtaskInput('');
                        }
                      }
                    }}
                    placeholder="Type subtask and press enter..."
                    className="flex-1 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-1.5 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (formSubtaskInput.trim()) {
                        setFormSubtasks((prev) => [...prev, formSubtaskInput.trim()]);
                        setFormSubtaskInput('');
                      }
                    }}
                    className="rounded-lg border border-slate-800 bg-slate-900 px-3 py-1.5 font-mono text-xs text-cyan-300"
                  >
                    Add
                  </button>
                </div>

                {formSubtasks.length > 0 && (
                  <div className="max-h-24 space-y-1 overflow-y-auto">
                    {formSubtasks.map((st, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between rounded bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-300"
                      >
                        <span>• {st}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setFormSubtasks((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="text-slate-500 hover:text-red-400"
                        >
                          <X className="size-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Reminder Link Option */}
              <label className="flex cursor-pointer items-center gap-2 pt-1 font-mono text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={formCreateReminder}
                  onChange={(e) => setFormCreateReminder(e.target.checked)}
                  className="size-4 rounded border-slate-700 bg-slate-900 text-cyan-500"
                />
                <span>Schedule synchronized Smart Reminder for this deadline</span>
              </label>

              <div className="flex items-center justify-end gap-3 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => setIsTaskModalOpen(false)}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 font-mono text-xs text-slate-400 hover:text-slate-200"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-5 py-2 font-mono text-xs font-semibold text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)] hover:border-cyan-400 hover:bg-cyan-500/30 hover:text-white"
                >
                  {isSubmitting ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Zap className="size-3.5 text-cyan-400" />
                  )}
                  <span>{editingTask ? 'UPDATE DIRECTIVE' : 'SAVE DIRECTIVE'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. Create Project Modal */}
      {isProjectModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-md rounded-2xl border border-cyan-500/30 bg-slate-950 p-6 shadow-[0_0_30px_rgba(0,240,255,0.15)]">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
              <div className="flex items-center gap-2">
                <FolderPlus className="size-4 text-cyan-400" />
                <h3 className="font-mono text-sm font-bold tracking-wider text-cyan-300 uppercase">
                  NEW PROJECT WORKSPACE
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsProjectModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveProject} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Project Name *
                </label>
                <input
                  type="text"
                  required
                  value={projName}
                  onChange={(e) => setProjName(e.target.value)}
                  placeholder="e.g. Personal Portfolio, Backend API"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={projDesc}
                  onChange={(e) => setProjDesc(e.target.value)}
                  placeholder="Objectives and scope..."
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Accent Color
                </label>
                <div className="flex items-center gap-2">
                  {PROJECT_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setProjColor(c)}
                      className={cn(
                        'size-6 rounded-full border-2 transition',
                        projColor === c ? 'scale-110 border-white' : 'border-transparent'
                      )}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => setIsProjectModalOpen(false)}
                  className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 font-mono text-xs text-slate-400 hover:text-slate-200"
                >
                  CANCEL
                </button>
                <button
                  type="submit"
                  className="rounded-lg border border-cyan-500/40 bg-cyan-500/20 px-5 py-2 font-mono text-xs font-semibold text-cyan-200 hover:border-cyan-400 hover:bg-cyan-500/30"
                >
                  CREATE WORKSPACE
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
