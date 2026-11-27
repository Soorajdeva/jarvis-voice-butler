'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Check,
  Clock,
  Edit2,
  Loader2,
  Plus,
  RefreshCw,
  Repeat,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import { type Reminder, type ReminderView } from '@/lib/reminders-db';
import { cn } from '@/lib/shadcn/utils';

export interface JarvisRemindersPanelProps {
  isOpen: boolean;
  onClose: () => void;
  onActionSound?: (type: 'directive' | 'success' | 'error' | 'click') => void;
  className?: string;
  isReminderSoundEnabled?: boolean;
  onToggleReminderSound?: () => void;
  reminderVolume?: number;
  onChangeReminderVolume?: (volume: number) => void;
  onPreviewReminderChime?: () => void;
}

const CATEGORIES = ['All', 'Work', 'Personal', 'Health', 'Finance', 'General'] as const;
const PRIORITIES = ['All', 'Urgent', 'High', 'Medium', 'Low'] as const;
const SNOOZE_OPTIONS = [5, 10, 15, 30, 60] as const;

export function JarvisRemindersPanel({
  isOpen,
  onClose,
  onActionSound,
  className,
  isReminderSoundEnabled = true,
  onToggleReminderSound,
  reminderVolume = 0.7,
  onChangeReminderVolume,
  onPreviewReminderChime,
}: JarvisRemindersPanelProps) {
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Active filters
  const [activeTab, setActiveTab] = useState<ReminderView>('today');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [selectedPriority, setSelectedPriority] = useState<string>('All');

  // Modal for Create/Edit
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null);

  // Form inputs
  const [formTitle, setFormTitle] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formDateTime, setFormDateTime] = useState('');
  const [formCategory, setFormCategory] = useState<
    'General' | 'Work' | 'Personal' | 'Health' | 'Finance'
  >('General');
  const [formPriority, setFormPriority] = useState<'Low' | 'Medium' | 'High' | 'Urgent'>('Medium');
  const [formRecurring, setFormRecurring] = useState<
    'none' | 'daily' | 'weekdays' | 'weekends' | 'weekly' | 'monthly'
  >('none');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fetch reminders from API
  const fetchReminders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (activeTab !== 'all') params.set('view', activeTab);
      if (selectedCategory !== 'All') params.set('category', selectedCategory);
      if (selectedPriority !== 'All') params.set('priority', selectedPriority);
      if (searchQuery.trim()) params.set('search', searchQuery.trim());

      const res = await fetch(`/api/reminders?${params.toString()}`);
      if (!res.ok) {
        throw new Error(`Failed to load reminders (status ${res.status})`);
      }
      const data = await res.json();
      if (data.ok && Array.isArray(data.reminders)) {
        setReminders(data.reminders);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedCategory, selectedPriority, searchQuery]);

  useEffect(() => {
    if (isOpen) {
      fetchReminders();
    }
  }, [isOpen, fetchReminders]);

  // Open modal for new reminder
  const handleOpenCreateModal = () => {
    setEditingReminder(null);
    setFormTitle('');
    setFormDescription('');
    setFormCategory('General');
    setFormPriority('Medium');
    setFormRecurring('none');

    // Default datetime: today + 1 hour in local time format for datetime-local
    const d = new Date();
    d.setHours(d.getHours() + 1);
    d.setMinutes(0);
    const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 16);
    setFormDateTime(localIso);

    setIsModalOpen(true);
    onActionSound?.('directive');
  };

  // Open modal for editing existing reminder
  const handleOpenEditModal = (reminder: Reminder) => {
    setEditingReminder(reminder);
    setFormTitle(reminder.title);
    setFormDescription(reminder.description || '');
    setFormCategory(reminder.category);
    setFormPriority(reminder.priority);
    setFormRecurring(reminder.recurring);

    try {
      const d = new Date(reminder.remind_at);
      const localIso = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
        .toISOString()
        .slice(0, 16);
      setFormDateTime(localIso);
    } catch {
      setFormDateTime('');
    }

    setIsModalOpen(true);
    onActionSound?.('directive');
  };

  // Save (Create or Update)
  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim() || !formDateTime) return;

    setIsSubmitting(true);
    try {
      const targetDate = new Date(formDateTime);
      // Format as ISO string with timezone offset
      const isoWithTz = targetDate.toISOString();

      if (editingReminder) {
        // Edit existing
        const res = await fetch(`/api/reminders/${editingReminder.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'edit',
            title: formTitle.trim(),
            description: formDescription.trim(),
            remind_at: isoWithTz,
            category: formCategory,
            priority: formPriority,
            recurring: formRecurring,
          }),
        });
        if (!res.ok) throw new Error('Failed to update reminder');
      } else {
        // Create new
        const res = await fetch('/api/reminders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: formTitle.trim(),
            description: formDescription.trim(),
            remind_at: isoWithTz,
            category: formCategory,
            priority: formPriority,
            recurring: formRecurring,
          }),
        });
        if (!res.ok) throw new Error('Failed to create reminder');
      }

      onActionSound?.('success');
      setIsModalOpen(false);
      fetchReminders();
    } catch (err: unknown) {
      console.error(err);
      onActionSound?.('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Mark Completed
  const handleToggleComplete = async (reminder: Reminder) => {
    try {
      const res = await fetch(`/api/reminders/${reminder.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'complete' }),
      });
      if (res.ok) {
        onActionSound?.('success');
        fetchReminders();
      }
    } catch (err) {
      console.error('Error toggling complete:', err);
    }
  };

  // Snooze
  const handleSnooze = async (reminderId: string, minutes: number) => {
    try {
      const res = await fetch(`/api/reminders/${reminderId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'snooze', minutes }),
      });
      if (res.ok) {
        onActionSound?.('directive');
        fetchReminders();
      }
    } catch (err) {
      console.error('Error snoozing reminder:', err);
    }
  };

  // Delete
  const handleDelete = async (reminderId: string) => {
    try {
      const res = await fetch(`/api/reminders/${reminderId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        onActionSound?.('directive');
        fetchReminders();
      }
    } catch (err) {
      console.error('Error deleting reminder:', err);
    }
  };

  // Format date helper for IST display
  const formatReminderTime = (isoString: string) => {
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
        'fixed inset-y-0 right-0 z-50 flex w-full max-w-xl flex-col bg-slate-950/95 shadow-2xl backdrop-blur-2xl transition-all duration-300 md:border-l md:border-cyan-500/20',
        className
      )}
    >
      {/* 1. Header */}
      <div className="flex items-center justify-between border-b border-cyan-500/20 px-6 py-4">
        <div className="flex items-center gap-3">
          <div className="flex size-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/40 text-cyan-400 shadow-[0_0_12px_rgba(0,240,255,0.25)]">
            <Bell className="size-4.5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-mono text-sm font-bold tracking-wider text-cyan-400 drop-shadow-[0_0_8px_rgba(0,240,255,0.4)]">
                SMART REMINDERS
              </h2>
              <span className="py-0.2 rounded border border-cyan-500/20 bg-cyan-950/60 px-1.5 font-mono text-[9px] font-semibold text-cyan-300/90">
                IST (ASIA/KOLKATA)
              </span>
            </div>
            <p className="font-mono text-[11px] text-slate-400">
              Autonomous Scheduled Alerts & Recurring Directives
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleOpenCreateModal}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-cyan-300 shadow-[0_0_10px_rgba(0,240,255,0.15)] transition-all hover:border-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-100"
          >
            <Plus className="size-3.5" />
            <span>NEW</span>
          </button>
          <button
            type="button"
            onClick={fetchReminders}
            title="Refresh reminders"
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

      {/* Reminder Audio SFX Feedback Toolbar */}
      <div className="flex items-center justify-between border-b border-cyan-500/15 bg-slate-950/70 px-6 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onToggleReminderSound?.();
              onActionSound?.('click');
            }}
            className={cn(
              'group flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] font-semibold transition-all',
              isReminderSoundEnabled
                ? 'border-cyan-500/40 bg-cyan-950/40 text-cyan-300 shadow-[0_0_8px_rgba(0,240,255,0.2)] hover:border-cyan-400 hover:bg-cyan-900/50'
                : 'border-slate-800 bg-slate-900/40 text-slate-500 hover:border-slate-700 hover:text-slate-400'
            )}
            title={
              isReminderSoundEnabled ? 'Disable Reminder Audio SFX' : 'Enable Reminder Audio SFX'
            }
          >
            {isReminderSoundEnabled ? (
              <>
                <BellRing className="size-3.5 text-cyan-400 transition-transform group-hover:scale-110" />
                <span>CHIME ACTIVE</span>
              </>
            ) : (
              <>
                <BellOff className="size-3.5 text-slate-500" />
                <span>CHIME MUTED</span>
              </>
            )}
          </button>

          {/* Volume slider */}
          <div className="flex items-center gap-2">
            <Volume2
              className={cn(
                'size-3.5',
                isReminderSoundEnabled ? 'text-cyan-400/80' : 'text-slate-600'
              )}
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={reminderVolume}
              disabled={!isReminderSoundEnabled}
              onChange={(e) => onChangeReminderVolume?.(parseFloat(e.target.value))}
              aria-label="Reminder chime volume"
              className={cn(
                'h-1.5 w-20 cursor-pointer appearance-none rounded-lg accent-cyan-400 transition-opacity',
                isReminderSoundEnabled
                  ? 'bg-cyan-950/80 opacity-100'
                  : 'cursor-not-allowed bg-slate-800 opacity-40'
              )}
            />
            <span
              className={cn(
                'font-mono text-[10px] tabular-nums',
                isReminderSoundEnabled ? 'text-cyan-300/80' : 'text-slate-600'
              )}
            >
              {Math.round(reminderVolume * 100)}%
            </span>
          </div>
        </div>

        {/* Preview SFX Button */}
        <button
          type="button"
          onClick={() => {
            onPreviewReminderChime?.();
          }}
          disabled={!isReminderSoundEnabled}
          className={cn(
            'flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[10px] font-semibold tracking-wider transition-all',
            isReminderSoundEnabled
              ? 'border-cyan-500/30 bg-cyan-950/30 text-cyan-400 hover:border-cyan-400 hover:bg-cyan-500/20 hover:text-cyan-200'
              : 'cursor-not-allowed border-slate-800 bg-slate-900/30 text-slate-600'
          )}
        >
          <Sparkles className="size-3 text-cyan-400" />
          <span>PREVIEW CHIME</span>
        </button>
      </div>

      {/* 2. Navigation Tabs */}
      <div className="flex border-b border-cyan-500/10 bg-slate-900/40 px-4">
        {(['today', 'upcoming', 'overdue', 'completed', 'all'] as ReminderView[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={cn(
              'relative px-4 py-2.5 font-mono text-xs font-semibold tracking-wider uppercase transition-all duration-150',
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

      {/* 3. Search & Filter Bar */}
      <div className="flex flex-col gap-2.5 border-b border-slate-800/80 bg-slate-950/40 px-4 py-3">
        <div className="relative w-full">
          <Search className="absolute top-2.5 left-3 size-3.5 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search reminders or descriptions..."
            className="w-full rounded-lg border border-slate-800 bg-slate-900/80 py-1.5 pr-3 pl-9 font-mono text-xs text-slate-200 placeholder-slate-500 transition focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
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

      {/* 4. Reminder List Content */}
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

        {!loading && !error && reminders.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-3 flex size-14 items-center justify-center rounded-2xl border border-slate-800 bg-slate-900/40 text-slate-600 shadow-[inset_0_0_20px_rgba(0,0,0,0.5)]">
              <Calendar className="size-6" />
            </div>
            <p className="font-mono text-xs font-semibold tracking-wider text-slate-400 uppercase">
              No Directives Found
            </p>
            <p className="mt-1 max-w-xs font-mono text-[11px] text-slate-600">
              Say &quot;Jarvis, remind me to call Amma at 7 PM&quot; or click &apos;+ NEW&apos; to
              schedule.
            </p>
          </div>
        )}

        {!loading &&
          reminders.map((reminder) => {
            const isCompleted = reminder.status === 'completed';
            const isOverdue = !isCompleted && new Date(reminder.remind_at) < new Date();

            return (
              <div
                key={reminder.id}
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
                  {/* Completion Toggle Button */}
                  <button
                    type="button"
                    onClick={() => handleToggleComplete(reminder)}
                    className={cn(
                      'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border transition-all duration-150',
                      isCompleted
                        ? 'border-emerald-500/50 bg-emerald-950/80 text-emerald-400 shadow-[0_0_8px_rgba(16,185,129,0.3)]'
                        : 'border-slate-700 bg-slate-800/80 text-transparent hover:border-cyan-400 hover:text-cyan-400/50'
                    )}
                  >
                    <Check className="size-3 stroke-[2.5]" />
                  </button>

                  {/* Body */}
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
                        {reminder.title}
                      </h3>

                      {/* Priority Tag */}
                      <span
                        className={cn(
                          'py-0.2 shrink-0 rounded px-1.5 font-mono text-[9px] font-bold tracking-wider uppercase',
                          reminder.priority === 'Urgent'
                            ? 'border border-red-500/40 bg-red-950/50 text-red-400 shadow-[0_0_6px_rgba(239,68,68,0.3)]'
                            : reminder.priority === 'High'
                              ? 'border border-amber-500/40 bg-amber-950/50 text-amber-400'
                              : reminder.priority === 'Low'
                                ? 'border border-slate-700 bg-slate-800 text-slate-400'
                                : 'border border-cyan-500/30 bg-cyan-950/40 text-cyan-400'
                        )}
                      >
                        {reminder.priority}
                      </span>
                    </div>

                    {reminder.description && (
                      <p className="mt-1 line-clamp-2 font-mono text-xs text-slate-400">
                        {reminder.description}
                      </p>
                    )}

                    {/* Metadata & Timestamp */}
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-slate-400">
                      <div
                        className={cn(
                          'flex items-center gap-1.5 font-medium',
                          isOverdue && !isCompleted
                            ? 'font-semibold text-red-400'
                            : 'text-cyan-300/90'
                        )}
                      >
                        <Clock className="size-3" />
                        <span>{formatReminderTime(reminder.remind_at)}</span>
                      </div>

                      {reminder.category && (
                        <span className="rounded bg-slate-800/80 px-1.5 py-0.5 text-[10px] text-slate-300">
                          {reminder.category}
                        </span>
                      )}

                      {reminder.recurring && reminder.recurring !== 'none' && (
                        <span className="flex items-center gap-1 rounded border border-cyan-500/20 bg-cyan-950/30 px-1.5 py-0.5 text-[10px] text-cyan-300">
                          <Repeat className="size-2.5" />
                          <span>{reminder.recurring}</span>
                        </span>
                      )}

                      {reminder.snooze_count > 0 && (
                        <span className="rounded border border-amber-500/20 bg-amber-950/40 px-1.5 py-0.5 text-[10px] text-amber-300">
                          Snoozed {reminder.snooze_count}x
                        </span>
                      )}
                    </div>

                    {/* Actions Row */}
                    <div className="mt-3 flex items-center justify-between border-t border-slate-800/60 pt-2.5">
                      {/* Snooze Quick Actions */}
                      {!isCompleted && (
                        <div className="flex items-center gap-1">
                          <span className="mr-0.5 font-mono text-[10px] text-slate-500">
                            Snooze:
                          </span>
                          {SNOOZE_OPTIONS.map((mins) => (
                            <button
                              key={mins}
                              type="button"
                              onClick={() => handleSnooze(reminder.id, mins)}
                              className="rounded border border-slate-800 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] text-slate-400 transition hover:border-cyan-500/40 hover:text-cyan-300"
                            >
                              +{mins}m
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="ml-auto flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenEditModal(reminder)}
                          className="flex size-7 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-cyan-500/40 hover:text-cyan-300"
                          title="Edit reminder"
                        >
                          <Edit2 className="size-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(reminder.id)}
                          className="flex size-7 items-center justify-center rounded border border-slate-800 text-slate-400 hover:border-red-500/40 hover:text-red-400"
                          title="Delete reminder"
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

      {/* 5. Create / Edit Directive Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-60 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md">
          <div className="relative w-full max-w-lg rounded-2xl border border-cyan-500/30 bg-slate-950 p-6 shadow-[0_0_30px_rgba(0,240,255,0.15)]">
            <div className="flex items-center justify-between border-b border-cyan-500/20 pb-3">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-cyan-400" />
                <h3 className="font-mono text-sm font-bold tracking-wider text-cyan-300 uppercase">
                  {editingReminder ? 'EDIT SCHEDULED DIRECTIVE' : 'NEW SCHEDULED DIRECTIVE'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="text-slate-400 hover:text-slate-200"
              >
                <X className="size-4" />
              </button>
            </div>

            <form onSubmit={handleSaveReminder} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Title / Directive *
                </label>
                <input
                  type="text"
                  required
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="e.g. Call Amma, Review project roadmap, Exercise"
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                  Description / Context (Optional)
                </label>
                <textarea
                  rows={2}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Extra notes or instructions..."
                  className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 placeholder-slate-600 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Date & Time (IST) *
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={formDateTime}
                    onChange={(e) => setFormDateTime(e.target.value)}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Category
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) => setFormCategory(e.target.value as Reminder['category'])}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                  >
                    <option value="General">General</option>
                    <option value="Work">Work</option>
                    <option value="Personal">Personal</option>
                    <option value="Health">Health</option>
                    <option value="Finance">Finance</option>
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
                    onChange={(e) => setFormPriority(e.target.value as Reminder['priority'])}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                  >
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                    <option value="Urgent">Urgent</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block font-mono text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                    Recurrence
                  </label>
                  <select
                    value={formRecurring}
                    onChange={(e) => setFormRecurring(e.target.value as Reminder['recurring'])}
                    className="w-full rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 font-mono text-xs text-slate-100 focus:border-cyan-500/60 focus:ring-1 focus:ring-cyan-500/30 focus:outline-none"
                  >
                    <option value="none">One-time (None)</option>
                    <option value="daily">Every Day (Daily)</option>
                    <option value="weekdays">Weekdays (Mon-Fri)</option>
                    <option value="weekends">Weekends (Sat-Sun)</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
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
                  <span>{editingReminder ? 'UPDATE DIRECTIVE' : 'SAVE DIRECTIVE'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
