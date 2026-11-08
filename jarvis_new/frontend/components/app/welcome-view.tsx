'use client';

import React from 'react';
import { Radio, Sparkles } from 'lucide-react';
import { JarvisHeroOrb } from '@/components/app/jarvis-hero-orb';
import { JarvisSystemStatus } from '@/components/app/jarvis-system-status';
import { JarvisTopNav } from '@/components/app/jarvis-top-nav';
import { cn } from '@/lib/shadcn/utils';

interface WelcomeViewProps {
  startButtonText: string;
  onStartCall: () => void;
  onLogout?: () => void;
  onChangePassword?: () => void;
}

export const WelcomeView = ({
  startButtonText,
  onStartCall,
  onLogout,
  onChangePassword,
  ref,
  className,
}: React.ComponentProps<'div'> & WelcomeViewProps) => {
  return (
    <div
      ref={ref}
      className={cn(
        'relative z-10 flex min-h-svh w-full flex-col justify-between overflow-x-hidden overflow-y-auto select-none',
        className
      )}
    >
      {/* 1. TOP NAVIGATION (Standby mode) */}
      <JarvisTopNav
        statusText="SYSTEM STANDBY"
        showDisconnect={false}
        onLogout={onLogout}
        onChangePassword={onChangePassword}
      />

      {/* 2. MAIN CENTER HERO AREA */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-4 text-center">
        {/* Central Standby Hero Orb */}
        <JarvisHeroOrb
          forcedState="ready"
          audioVisualizerType="aura"
          audioVisualizerColor="#1fd5f9"
        />

        {/* Cinematic Headline */}
        <div className="mt-5 flex max-w-lg flex-col items-center">
          <h1 className="text-xl font-light tracking-wide text-slate-100 drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] sm:text-2xl md:text-3xl">
            Jarvis Command Center
          </h1>
          <p className="mt-1.5 font-mono text-xs tracking-widest text-cyan-400/80 uppercase">
            Personal AI Operating System • Online
          </p>

          {/* Futuristic Initialize Button */}
          <button
            type="button"
            onClick={onStartCall}
            className={cn(
              'group relative mt-7 flex items-center justify-center gap-3 overflow-hidden rounded-full px-8 py-3.5',
              'border border-cyan-400/60 bg-black/60 backdrop-blur-xl',
              'font-mono text-xs font-bold tracking-[0.2em] text-cyan-300 uppercase',
              'shadow-[0_0_25px_rgba(0,240,255,0.25)] transition-all duration-300',
              'hover:scale-105 hover:border-cyan-300 hover:bg-cyan-950/40 hover:text-cyan-100 hover:shadow-[0_0_40px_rgba(0,240,255,0.5)]',
              'focus-visible:ring-4 focus-visible:ring-cyan-400/40 focus-visible:outline-none'
            )}
          >
            {/* Shimmer sweep effect */}
            <span className="pointer-events-none absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-cyan-400/20 to-transparent transition-transform duration-1000 group-hover:translate-x-full" />

            <Sparkles className="size-4 animate-pulse text-cyan-400" />
            <span>{startButtonText || 'INITIALIZE JARVIS'}</span>
            <Radio className="size-3.5 text-cyan-400/60" />
          </button>
        </div>
      </main>

      {/* 3. BOTTOM TELEMETRY STATUS */}
      <JarvisSystemStatus visualState="ready" />
    </div>
  );
};
