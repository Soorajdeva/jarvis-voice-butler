'use client';

import React, { useEffect, useState } from 'react';
import {
  Bell,
  Brain,
  KeyRound,
  ListTodo,
  Lock,
  Power,
  Radio,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { cn } from '@/lib/shadcn/utils';

interface JarvisTopNavProps {
  statusText?: string;
  onDisconnect?: () => void;
  showDisconnect?: boolean;
  onLogout?: () => void;
  onChangePassword?: () => void;
  isSfxEnabled?: boolean;
  onToggleSfx?: () => void;
  onToggleReminders?: () => void;
  isRemindersOpen?: boolean;
  remindersCount?: number;
  onToggleTasks?: () => void;
  isTasksOpen?: boolean;
  tasksCount?: number;
  onToggleMemory?: () => void;
  isMemoryOpen?: boolean;
  memoryCount?: number;
  className?: string;
}

export function JarvisTopNav({
  statusText = 'SYSTEM ONLINE',
  onDisconnect,
  showDisconnect = true,
  onLogout,
  onChangePassword,
  isSfxEnabled = true,
  onToggleSfx,
  onToggleReminders,
  isRemindersOpen = false,
  remindersCount = 0,
  onToggleTasks,
  isTasksOpen = false,
  tasksCount = 0,
  onToggleMemory,
  isMemoryOpen = false,
  memoryCount = 0,
  className,
}: JarvisTopNavProps) {
  const [timeString, setTimeString] = useState<string>('');

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(
        now.toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      );
    };

    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  return (
    <header
      className={cn(
        'relative z-30 flex w-full items-center justify-between px-5 py-4 md:px-8',
        'border-b border-cyan-500/10 bg-black/40 backdrop-blur-md',
        className
      )}
    >
      {/* Left: Jarvis Brand & Identifier */}
      <div className="flex items-center gap-3.5">
        <div className="relative flex size-9 items-center justify-center rounded-lg border border-cyan-500/30 bg-cyan-950/20 shadow-[0_0_12px_rgba(0,240,255,0.2)]">
          {/* Cyber Logo Icon */}
          <svg
            className="size-5 text-cyan-400"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polygon points="12 2 2 8.5 2 15.5 12 22 22 15.5 22 8.5 12 2" />
            <circle cx="12" cy="12" r="3.5" className="fill-cyan-400/20 text-cyan-300" />
            <line x1="12" y1="2" x2="12" y2="8.5" />
            <line x1="12" y1="15.5" x2="12" y2="22" />
          </svg>
          <span className="absolute -top-0.5 -right-0.5 size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
        </div>

        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold tracking-widest text-cyan-400 drop-shadow-[0_0_8px_rgba(0,240,255,0.4)]">
              JARVIS
            </span>
            <span className="hidden rounded border border-cyan-500/20 bg-cyan-950/60 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-cyan-300/80 md:inline-block">
              OS v2.4
            </span>
          </div>
          <span className="font-mono text-[10px] tracking-[0.22em] text-slate-400">
            PERSONAL AI ASSISTANT
          </span>
        </div>
      </div>

      {/* Right: Clock, Online Status & Disconnect Control */}
      <div className="flex items-center gap-3 md:gap-5">
        {/* Real-time Clock */}
        {timeString && (
          <div className="hidden items-center gap-1.5 rounded-full border border-cyan-500/20 bg-cyan-950/30 px-3 py-1 font-mono text-xs font-medium text-cyan-200/90 shadow-[0_0_10px_rgba(0,240,255,0.05)] sm:flex">
            <Radio className="size-3 animate-pulse text-cyan-400" />
            <span>{timeString}</span>
          </div>
        )}

        {/* System Online Status Pill */}
        <div className="flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-950/20 px-3 py-1 font-mono text-xs font-semibold text-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.15)]">
          <span className="relative flex size-2">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-emerald-500 shadow-[0_0_6px_#10b981]" />
          </span>
          <span className="tracking-wider">{statusText}</span>
        </div>

        {/* Smart Reminders HUD Trigger */}
        {onToggleReminders && (
          <button
            type="button"
            onClick={onToggleReminders}
            aria-label="Toggle Smart Reminders panel"
            aria-expanded={isRemindersOpen}
            title="Open Smart Reminders (IST)"
            className={cn(
              'relative flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs transition-all duration-200 select-none',
              isRemindersOpen
                ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.4)]'
                : 'border-cyan-500/30 bg-cyan-950/20 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-950/40 hover:text-cyan-100'
            )}
          >
            <Bell className="size-3 text-cyan-400" />
            <span className="hidden tracking-wider sm:inline">REMINDERS</span>
            {remindersCount > 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-cyan-500 font-mono text-[9px] font-bold text-black shadow-[0_0_8px_#00f0ff]">
                {remindersCount}
              </span>
            )}
          </button>
        )}

        {/* Task Manager HUD Trigger */}
        {onToggleTasks && (
          <button
            type="button"
            onClick={onToggleTasks}
            aria-label="Toggle Task Manager panel"
            aria-expanded={isTasksOpen}
            title="Open Task Manager"
            className={cn(
              'relative flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs transition-all duration-200 select-none',
              isTasksOpen
                ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.4)]'
                : 'border-cyan-500/30 bg-cyan-950/20 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-950/40 hover:text-cyan-100'
            )}
          >
            <ListTodo className="size-3 text-cyan-400" />
            <span className="hidden tracking-wider sm:inline">TASKS</span>
            {tasksCount > 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-teal-400 font-mono text-[9px] font-bold text-black shadow-[0_0_8px_#14b8a6]">
                {tasksCount}
              </span>
            )}
          </button>
        )}

        {/* Neural Memory Core HUD Trigger */}
        {onToggleMemory && (
          <button
            type="button"
            onClick={onToggleMemory}
            aria-label="Toggle Neural Memory Bank panel"
            aria-expanded={isMemoryOpen}
            title="Open Neural Memory Core"
            className={cn(
              'relative flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs transition-all duration-200 select-none',
              isMemoryOpen
                ? 'border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_12px_rgba(0,240,255,0.4)]'
                : 'border-cyan-500/30 bg-cyan-950/20 text-cyan-300 hover:border-cyan-400 hover:bg-cyan-950/40 hover:text-cyan-100'
            )}
          >
            <Brain className="size-3 text-cyan-400" />
            <span className="hidden tracking-wider sm:inline">MEMORY</span>
            {memoryCount > 0 && (
              <span className="flex size-4 items-center justify-center rounded-full bg-cyan-400 font-mono text-[9px] font-bold text-black shadow-[0_0_8px_#00f0ff]">
                {memoryCount}
              </span>
            )}
          </button>
        )}

        {/* Cybernetic SFX Audio Toggle */}
        {onToggleSfx && (
          <button
            type="button"
            onClick={onToggleSfx}
            aria-label={
              isSfxEnabled ? 'Mute cybernetic sound effects' : 'Unmute cybernetic sound effects'
            }
            title={isSfxEnabled ? 'Cybernetic SFX: Enabled' : 'Cybernetic SFX: Muted'}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-mono text-xs transition-all duration-200 select-none',
              isSfxEnabled
                ? 'border-cyan-500/30 bg-cyan-950/25 text-cyan-300 shadow-[0_0_10px_rgba(0,240,255,0.12)] hover:border-cyan-400 hover:text-cyan-100'
                : 'border-slate-800 bg-black/40 text-slate-500 hover:border-slate-700 hover:text-slate-400'
            )}
          >
            {isSfxEnabled ? (
              <Volume2 className="size-3 text-cyan-400" />
            ) : (
              <VolumeX className="size-3 text-slate-500" />
            )}
            <span className="hidden tracking-wider sm:inline">
              {isSfxEnabled ? 'SFX ON' : 'SFX MUTED'}
            </span>
          </button>
        )}

        {/* Disconnect Control (Subtle, sleek replacement for red meeting button) */}
        {showDisconnect && onDisconnect && (
          <button
            type="button"
            onClick={onDisconnect}
            aria-label="Disconnect Jarvis session"
            title="Disconnect session"
            className="flex items-center gap-1.5 rounded-full border border-red-500/30 bg-red-950/20 px-3 py-1 font-mono text-xs font-medium text-red-400/90 transition-all hover:border-red-400 hover:bg-red-950/40 hover:text-red-200 focus-visible:ring-2 focus-visible:ring-red-400/50 focus-visible:outline-none"
          >
            <Power className="size-3 text-red-400" />
            <span className="hidden tracking-wider sm:inline">DISCONNECT</span>
          </button>
        )}

        {/* Change Administrator Password Control */}
        {onChangePassword && (
          <button
            type="button"
            onClick={onChangePassword}
            aria-label="Change administrator credentials"
            title="Change password"
            className="flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-950/20 px-3 py-1 font-mono text-xs font-medium text-cyan-300 transition-all hover:border-cyan-400 hover:bg-cyan-950/40 hover:text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-400/50 focus-visible:outline-none"
          >
            <KeyRound className="size-3 text-cyan-400" />
            <span className="hidden tracking-wider sm:inline">KEY</span>
          </button>
        )}

        {/* Lock Terminal / Logout Control */}
        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Lock terminal and logout"
            title="Lock terminal and logout"
            className="flex items-center gap-1.5 rounded-full border border-cyan-500/30 bg-cyan-950/20 px-3 py-1 font-mono text-xs font-medium text-cyan-300 transition-all hover:border-cyan-400 hover:bg-cyan-950/40 hover:text-cyan-100 focus-visible:ring-2 focus-visible:ring-cyan-400/50 focus-visible:outline-none"
          >
            <Lock className="size-3 text-cyan-400" />
            <span className="hidden tracking-wider sm:inline">LOCK TERMINAL</span>
          </button>
        )}
      </div>
    </header>
  );
}
