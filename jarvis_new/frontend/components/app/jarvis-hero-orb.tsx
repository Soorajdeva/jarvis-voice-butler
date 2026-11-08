'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { useVoiceAssistant } from '@livekit/components-react';
import { AudioVisualizer } from '@/components/agents-ui/blocks/agent-session-view-01/components/audio-visualizer';
import { cn } from '@/lib/shadcn/utils';

export type JarvisVisualState =
  'ready' | 'listening' | 'processing' | 'executing' | 'complete' | 'failed';

interface JarvisHeroOrbProps {
  forcedState?: JarvisVisualState;
  audioVisualizerType?: 'bar' | 'wave' | 'grid' | 'radial' | 'aura';
  audioVisualizerColor?: `#${string}`;
  audioVisualizerColorShift?: number;
  className?: string;
}

export function JarvisHeroOrb({
  forcedState,
  audioVisualizerType = 'aura',
  audioVisualizerColor = '#1fd5f9',
  audioVisualizerColorShift = 0.3,
  className,
}: JarvisHeroOrbProps) {
  const { state: agentState } = useVoiceAssistant();

  // Resolve visual state from LiveKit agentState or forced override
  const visualState: JarvisVisualState = React.useMemo(() => {
    if (forcedState) return forcedState;
    switch (agentState) {
      case 'listening':
        return 'listening';
      case 'thinking':
        return 'processing';
      case 'speaking':
        return 'executing';
      default:
        return 'ready';
    }
  }, [forcedState, agentState]);

  // State-specific styling metadata
  const stateConfig = React.useMemo(() => {
    switch (visualState) {
      case 'listening':
        return {
          label: 'LISTENING',
          badgeClass:
            'border-cyan-400/50 bg-cyan-950/40 text-cyan-300 shadow-[0_0_15px_rgba(0,240,255,0.35)]',
          dotClass: 'bg-cyan-400 animate-ping',
          orbClass: 'animate-jarvis-pulse-active',
          radarClass: 'animate-jarvis-radar opacity-80',
          glowColor: 'rgba(0, 240, 255, 0.45)',
        };
      case 'processing':
        return {
          label: 'PROCESSING',
          badgeClass:
            'border-blue-400/50 bg-blue-950/40 text-blue-300 shadow-[0_0_15px_rgba(59,130,246,0.35)]',
          dotClass: 'bg-blue-400 animate-spin',
          orbClass: 'animate-pulse',
          radarClass: 'animate-jarvis-radar-fast opacity-90',
          glowColor: 'rgba(59, 130, 246, 0.5)',
        };
      case 'executing':
        return {
          label: 'EXECUTING',
          badgeClass:
            'border-cyan-300/60 bg-cyan-950/50 text-cyan-200 shadow-[0_0_20px_rgba(0,240,255,0.5)]',
          dotClass: 'bg-cyan-300 animate-pulse',
          orbClass: 'animate-jarvis-pulse-active',
          radarClass: 'animate-jarvis-radar-fast opacity-100',
          glowColor: 'rgba(0, 240, 255, 0.6)',
        };
      case 'complete':
        return {
          label: 'COMPLETE',
          badgeClass:
            'border-emerald-400/50 bg-emerald-950/40 text-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.35)]',
          dotClass: 'bg-emerald-400',
          orbClass: 'animate-jarvis-breathe',
          radarClass: 'animate-jarvis-radar opacity-60',
          glowColor: 'rgba(16, 185, 129, 0.4)',
        };
      case 'failed':
        return {
          label: 'ACTION FAILED',
          badgeClass:
            'border-red-400/50 bg-red-950/40 text-red-300 shadow-[0_0_15px_rgba(239,68,68,0.35)]',
          dotClass: 'bg-red-400',
          orbClass: '',
          radarClass: 'opacity-40',
          glowColor: 'rgba(239, 68, 68, 0.4)',
        };
      case 'ready':
      default:
        return {
          label: 'READY',
          badgeClass:
            'border-cyan-500/30 bg-cyan-950/30 text-cyan-400 shadow-[0_0_10px_rgba(0,240,255,0.15)]',
          dotClass: 'bg-cyan-400',
          orbClass: 'animate-jarvis-breathe',
          radarClass: 'animate-jarvis-radar opacity-40',
          glowColor: 'rgba(0, 240, 255, 0.2)',
        };
    }
  }, [visualState]);

  return (
    <div
      className={cn('relative flex flex-col items-center justify-center select-none', className)}
    >
      {/* Central Visualizer & Concentric Rings Container */}
      <div className="relative flex size-[200px] items-center justify-center sm:size-[250px] md:size-[290px] lg:size-[340px]">
        {/* Outer Interactive Ripple waves during listening/executing */}
        {(visualState === 'listening' || visualState === 'executing') && (
          <>
            <span className="animate-jarvis-ripple pointer-events-none absolute inset-0 rounded-full border border-cyan-400/40" />
            <span
              className="animate-jarvis-ripple pointer-events-none absolute inset-0 rounded-full border border-cyan-400/30"
              style={{ animationDelay: '0.65s' }}
            />
          </>
        )}

        {/* Ambient State Glow Drop-Shadow */}
        <div
          className="pointer-events-none absolute inset-8 rounded-full blur-2xl transition-all duration-700"
          style={{
            backgroundColor: stateConfig.glowColor,
          }}
        />

        {/* Outer Rotating HUD Segmented Ring */}
        <svg
          className={cn(
            'pointer-events-none absolute inset-0 size-full text-cyan-400/40 transition-opacity duration-500',
            stateConfig.radarClass
          )}
          viewBox="0 0 400 400"
          fill="none"
        >
          {/* Segmented outer ring */}
          <circle
            cx="200"
            cy="200"
            r="185"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="18 10 4 10"
          />
          {/* Secondary counter ring */}
          <circle
            cx="200"
            cy="200"
            r="165"
            stroke="currentColor"
            strokeWidth="1"
            strokeDasharray="60 30 10 30"
            className="opacity-60"
          />
          {/* Crosshair ticks */}
          <line x1="200" y1="5" x2="200" y2="18" stroke="currentColor" strokeWidth="2" />
          <line x1="200" y1="382" x2="200" y2="395" stroke="currentColor" strokeWidth="2" />
          <line x1="5" y1="200" x2="18" y2="200" stroke="currentColor" strokeWidth="2" />
          <line x1="382" y1="200" x2="395" y2="200" stroke="currentColor" strokeWidth="2" />
        </svg>

        {/* Inner Tech Target Brackets */}
        <div className="pointer-events-none absolute inset-4 rounded-full border border-cyan-500/10" />
        <div className="pointer-events-none absolute top-3 left-3 size-4 border-t-2 border-l-2 border-cyan-400/40" />
        <div className="pointer-events-none absolute top-3 right-3 size-4 border-t-2 border-r-2 border-cyan-400/40" />
        <div className="pointer-events-none absolute bottom-3 left-3 size-4 border-b-2 border-l-2 border-cyan-400/40" />
        <div className="pointer-events-none absolute right-3 bottom-3 size-4 border-r-2 border-b-2 border-cyan-400/40" />

        {/* Central Audio Visualizer (Aura WebGL Shader or selected visualizer) */}
        <div
          className={cn(
            'relative flex size-[170px] items-center justify-center transition-transform duration-500 sm:size-[210px] md:size-[250px] lg:size-[290px]',
            stateConfig.orbClass
          )}
        >
          <AudioVisualizer
            isChatOpen={false}
            audioVisualizerType={audioVisualizerType}
            audioVisualizerColor={audioVisualizerColor}
            audioVisualizerColorShift={audioVisualizerColorShift}
            themeMode="dark"
            className="size-full md:size-full"
          />
        </div>
      </div>

      {/* State Indicator Pill Badge (Prominent & Clean) */}
      <AnimatePresence mode="wait">
        <motion.div
          key={stateConfig.label}
          initial={{ opacity: 0, y: 4, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.95 }}
          transition={{ duration: 0.2 }}
          className="mt-2"
        >
          <div
            className={cn(
              'flex items-center gap-2 rounded-full border px-4 py-1.5 font-mono text-xs font-bold tracking-[0.25em] backdrop-blur-md transition-all duration-300',
              stateConfig.badgeClass
            )}
          >
            <span
              className={cn(
                'size-1.5 rounded-full shadow-[0_0_8px_currentColor]',
                stateConfig.dotClass
              )}
            />
            <span>{stateConfig.label}</span>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
