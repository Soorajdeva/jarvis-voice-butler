'use client';

import React from 'react';
import { cn } from '@/lib/shadcn/utils';
import type { JarvisVisualState } from './jarvis-hero-orb';

interface JarvisSystemStatusProps {
  visualState: JarvisVisualState;
  className?: string;
}

export function JarvisSystemStatus({ visualState, className }: JarvisSystemStatusProps) {
  const agentLabel =
    visualState === 'listening'
      ? 'VOICE UPLINK ACTIVE'
      : visualState === 'processing'
        ? 'CORE PROCESSING'
        : visualState === 'executing'
          ? 'TASK EXECUTION ACTIVE'
          : 'AGENT READY';

  return (
    <footer
      className={cn(
        'relative z-20 flex w-full items-center justify-center gap-3 px-4 py-2 select-none md:gap-6',
        'font-mono text-[10px] tracking-[0.2em] text-slate-500 md:text-[11px]',
        className
      )}
    >
      {/* System Online */}
      <div className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#10b981]" />
        <span className="text-slate-400">SYSTEM ONLINE</span>
      </div>

      <span className="text-cyan-500/20">|</span>

      {/* Voice Connected */}
      <div className="flex items-center gap-1.5">
        <span className="size-1.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
        <span className="text-slate-400">VOICE CONNECTED</span>
      </div>

      <span className="text-cyan-500/20">|</span>

      {/* Session Memory */}
      <div className="hidden items-center gap-1.5 sm:flex">
        <span className="size-1.5 rounded-full bg-cyan-400/80 shadow-[0_0_6px_#00f0ff]" />
        <span className="text-slate-400">SESSION MEMORY ACTIVE</span>
      </div>

      <span className="hidden text-cyan-500/20 sm:inline">|</span>

      {/* Agent State */}
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'size-1.5 rounded-full transition-colors duration-300',
            visualState === 'ready'
              ? 'bg-cyan-400 shadow-[0_0_6px_#00f0ff]'
              : visualState === 'listening'
                ? 'animate-ping bg-cyan-300 shadow-[0_0_8px_#00f0ff]'
                : visualState === 'processing'
                  ? 'animate-pulse bg-blue-400 shadow-[0_0_8px_#3b82f6]'
                  : visualState === 'executing'
                    ? 'bg-cyan-300 shadow-[0_0_8px_#00f0ff]'
                    : visualState === 'complete'
                      ? 'bg-emerald-400 shadow-[0_0_8px_#10b981]'
                      : 'bg-red-400 shadow-[0_0_8px_#ef4444]'
          )}
        />
        <span className="text-cyan-300/80">{agentLabel}</span>
      </div>
    </footer>
  );
}
