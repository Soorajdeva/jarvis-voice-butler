'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  CloudSun,
  Globe,
  Loader2,
  Monitor,
  Music,
  Search,
  ShieldAlert,
  Sparkles,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/shadcn/utils';

export interface QuickDirective {
  id: string;
  label: string;
  prompt: string;
  icon: React.ComponentType<{ className?: string }>;
  tooltip?: string;
  badge?: string;
}

export const DEFAULT_DIRECTIVES: QuickDirective[] = [
  {
    id: 'claude',
    label: 'Open Claude',
    prompt: 'Open Claude and type hi',
    icon: Globe,
    tooltip: 'Navigate to Claude AI and initiate session',
  },
  {
    id: 'theme-song',
    label: 'Theme Song',
    prompt: 'Play my theme song',
    icon: Music,
    tooltip: 'Play the Jarvis orchestral theme',
  },
  {
    id: 'weather',
    label: 'Weather Report',
    prompt: 'Check the current weather',
    icon: CloudSun,
    tooltip: 'Retrieve real-time atmospheric forecast',
  },
  {
    id: 'ai-news',
    label: 'AI Intel',
    prompt: 'Search the web for top AI news today',
    icon: Search,
    tooltip: 'Search the global web for breaking AI developments',
  },
  {
    id: 'screen-vision',
    label: 'Analyze Screen',
    prompt: 'Look at my screen and tell me what you see',
    icon: Monitor,
    tooltip: 'Inspect active desktop screen stream',
  },
  {
    id: 'status-check',
    label: 'System Status',
    prompt: 'Jarvis, you there?',
    icon: Sparkles,
    tooltip: 'Conduct diagnostic audio handshake',
  },
  {
    id: 'wipe-session',
    label: 'Wipe Cookies',
    prompt: 'Jarvis, clear all browser cookies and session memory',
    icon: ShieldAlert,
    tooltip: 'Clear stored browser cookies and credentials',
  },
];

interface JarvisQuickCommandsProps {
  onExecute: (commandText: string) => Promise<void> | void;
  disabled?: boolean;
  className?: string;
}

export function JarvisQuickCommands({
  onExecute,
  disabled = false,
  className,
}: JarvisQuickCommandsProps) {
  const [activeDirectiveId, setActiveDirectiveId] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleClick = async (directive: QuickDirective) => {
    if (disabled || activeDirectiveId) return;

    try {
      setActiveDirectiveId(directive.id);
      await onExecute(directive.prompt);
    } catch (err) {
      console.error('Failed executing directive:', err);
    } finally {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
      timeoutRef.current = setTimeout(() => {
        setActiveDirectiveId(null);
      }, 1500);
    }
  };

  return (
    <div
      className={cn('relative flex w-full max-w-2xl flex-col items-center gap-1.5 px-4', className)}
    >
      {/* Header bar */}
      <div className="flex w-full items-center justify-between px-1">
        <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-widest text-cyan-400/80 uppercase">
          <Zap className="size-3 text-cyan-400" />
          <span>Quick Protocols</span>
        </div>
        <span className="font-mono text-[9px] text-slate-500">1-CLICK DIRECTIVES</span>
      </div>

      {/* Directives horizontal scroll/wrap list */}
      <div className="hud-scrollbar flex w-full items-center gap-2 overflow-x-auto py-1 sm:flex-wrap sm:justify-center">
        {DEFAULT_DIRECTIVES.map((directive) => {
          const Icon = directive.icon;
          const isActive = activeDirectiveId === directive.id;

          return (
            <button
              key={directive.id}
              type="button"
              disabled={disabled || (Boolean(activeDirectiveId) && !isActive)}
              onClick={() => handleClick(directive)}
              title={directive.tooltip || directive.prompt}
              className={cn(
                'group relative flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 font-mono text-xs transition-all duration-200 select-none',
                'bg-black/40 shadow-xs backdrop-blur-md',
                isActive
                  ? 'scale-102 border-cyan-400 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.4)]'
                  : 'border-cyan-500/25 text-slate-300 hover:border-cyan-400/70 hover:bg-cyan-950/30 hover:text-cyan-100 hover:shadow-[0_0_12px_rgba(0,240,255,0.18)] active:scale-97',
                disabled &&
                  'cursor-not-allowed opacity-40 hover:border-cyan-500/25 hover:bg-black/40 hover:text-slate-300 hover:shadow-none'
              )}
            >
              {isActive ? (
                <Loader2 className="size-3.5 animate-spin text-cyan-300" />
              ) : (
                <Icon className="size-3.5 text-cyan-400/90 transition-transform duration-200 group-hover:scale-110 group-hover:text-cyan-300" />
              )}
              <span className="font-sans text-[11px] font-medium tracking-tight">
                {directive.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
