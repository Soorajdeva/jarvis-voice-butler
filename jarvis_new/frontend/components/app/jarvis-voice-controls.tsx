'use client';

import React from 'react';
import { Track } from 'livekit-client';
import {
  Activity,
  Bell,
  Brain,
  Camera,
  Globe,
  ListTodo,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
} from 'lucide-react';
import { useTrackToggle, useVoiceAssistant } from '@livekit/components-react';
import { cn } from '@/lib/shadcn/utils';
import type { JarvisVisualState } from './jarvis-hero-orb';

interface JarvisVoiceControlsProps {
  visualState: JarvisVisualState;
  isTranscriptOpen: boolean;
  isActivityOpen: boolean;
  isBrowserFeedOpen?: boolean;
  hasBrowserFeed?: boolean;
  isRemindersOpen?: boolean;
  onToggleReminders?: () => void;
  pendingRemindersCount?: number;
  isTasksOpen?: boolean;
  onToggleTasks?: () => void;
  pendingTasksCount?: number;
  isMemoryOpen?: boolean;
  onToggleMemory?: () => void;
  memoryCount?: number;
  messageCount?: number;
  hasActiveTask?: boolean;
  onToggleTranscript: () => void;
  onToggleActivity: () => void;
  onToggleBrowserFeed?: () => void;
  supportsVideoInput?: boolean;
  supportsScreenShare?: boolean;
  onActionSound?: (type: 'click' | 'toggle') => void;
  className?: string;
}

export function JarvisVoiceControls({
  visualState,
  isTranscriptOpen,
  isActivityOpen,
  isBrowserFeedOpen = false,
  hasBrowserFeed = false,
  isRemindersOpen = false,
  onToggleReminders,
  pendingRemindersCount = 0,
  isTasksOpen = false,
  onToggleTasks,
  pendingTasksCount = 0,
  isMemoryOpen = false,
  onToggleMemory,
  memoryCount = 0,
  messageCount = 0,
  hasActiveTask = false,
  onToggleTranscript,
  onToggleActivity,
  onToggleBrowserFeed,
  supportsVideoInput = true,
  supportsScreenShare = true,
  onActionSound,
  className,
}: JarvisVoiceControlsProps) {
  const { state: agentState } = useVoiceAssistant();

  // Use the native LiveKit microphone toggle hook
  const {
    enabled: isMicEnabled,
    pending: isMicPending,
    toggle: toggleMic,
  } = useTrackToggle({
    source: Track.Source.Microphone,
  });

  // Use the native LiveKit camera toggle hook
  const {
    enabled: isCameraEnabled,
    pending: isCameraPending,
    toggle: toggleCamera,
  } = useTrackToggle({
    source: Track.Source.Camera,
  });

  // Use the native LiveKit screen share toggle hook
  const {
    enabled: isScreenShareEnabled,
    pending: isScreenSharePending,
    toggle: toggleScreenShare,
  } = useTrackToggle({
    source: Track.Source.ScreenShare,
  });

  const isListening = visualState === 'listening' || agentState === 'listening';
  const isProcessing = visualState === 'processing' || agentState === 'thinking';

  return (
    <div className={cn('relative flex items-center justify-center gap-5 select-none', className)}>
      {/* Left Control: Transcript HUD Toggle */}
      <button
        type="button"
        onClick={() => {
          onActionSound?.('click');
          onToggleTranscript();
        }}
        aria-label="Toggle transcript log"
        aria-expanded={isTranscriptOpen}
        aria-haspopup="dialog"
        title={isTranscriptOpen ? 'Close Transcript' : 'Open Transcript'}
        className={cn(
          'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
          'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
          isTranscriptOpen
            ? 'border-cyan-400/80 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)]'
            : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
        )}
      >
        <MessageSquare className="size-4" />
        {messageCount > 0 && !isTranscriptOpen && (
          <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-cyan-500 font-mono text-[10px] font-bold text-black shadow-[0_0_6px_#00f0ff]">
            {messageCount > 9 ? '9+' : messageCount}
          </span>
        )}
      </button>

      {/* Vision Control: Camera Toggle Button */}
      {supportsVideoInput && (
        <button
          type="button"
          onClick={() => {
            onActionSound?.('toggle');
            void toggleCamera();
          }}
          disabled={isCameraPending}
          aria-label={isCameraEnabled ? 'Disable optical camera' : 'Enable optical camera'}
          title={isCameraEnabled ? 'Turn off camera' : 'Stream camera to Jarvis'}
          className={cn(
            'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
            'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
            isCameraEnabled
              ? 'border-cyan-400/80 bg-cyan-950/70 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.35)]'
              : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
          )}
        >
          {isCameraPending ? (
            <Loader2 className="size-4 animate-spin text-cyan-300" />
          ) : (
            <Camera
              className={cn(
                'size-4',
                isCameraEnabled && 'text-cyan-300 drop-shadow-[0_0_6px_#00f0ff]'
              )}
            />
          )}
          {isCameraEnabled && (
            <span className="absolute -top-1 -right-1 flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
            </span>
          )}
        </button>
      )}

      {/* Vision Control: Screen Share Toggle Button */}
      {supportsScreenShare && (
        <button
          type="button"
          onClick={() => {
            onActionSound?.('toggle');
            void toggleScreenShare();
          }}
          disabled={isScreenSharePending}
          aria-label={isScreenShareEnabled ? 'Stop screen sharing' : 'Share screen with Jarvis'}
          title={isScreenShareEnabled ? 'Stop sharing screen' : 'Stream desktop screen to Jarvis'}
          className={cn(
            'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
            'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
            isScreenShareEnabled
              ? 'border-cyan-400/80 bg-cyan-950/70 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.35)]'
              : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
          )}
        >
          {isScreenSharePending ? (
            <Loader2 className="size-4 animate-spin text-cyan-300" />
          ) : (
            <Monitor
              className={cn(
                'size-4',
                isScreenShareEnabled && 'text-cyan-300 drop-shadow-[0_0_6px_#00f0ff]'
              )}
            />
          )}
          {isScreenShareEnabled && (
            <span className="absolute -top-1 -right-1 flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
            </span>
          )}
        </button>
      )}

      {/* Center Primary Control: Large Circular Jarvis Microphone Button */}
      <div className="relative flex items-center justify-center">
        {/* Animated concentric acoustic waves during active listening */}
        {isListening && isMicEnabled && (
          <>
            <span className="animate-jarvis-ripple pointer-events-none absolute size-20 rounded-full border border-cyan-400/50" />
            <span
              className="animate-jarvis-ripple pointer-events-none absolute size-20 rounded-full border border-cyan-400/30"
              style={{ animationDelay: '0.7s' }}
            />
          </>
        )}

        {/* Ambient microphone glow */}
        <div
          className={cn(
            'pointer-events-none absolute size-16 rounded-full blur-md transition-all duration-500',
            !isMicEnabled
              ? 'bg-red-500/20'
              : isListening
                ? 'bg-cyan-400/40'
                : isProcessing
                  ? 'bg-blue-500/30'
                  : 'bg-cyan-500/20'
          )}
        />

        {/* The Microphone Button */}
        <button
          type="button"
          onClick={() => {
            onActionSound?.('toggle');
            void toggleMic();
          }}
          disabled={isMicPending}
          aria-label={isMicEnabled ? 'Mute microphone' : 'Unmute microphone'}
          title={isMicEnabled ? 'Click to Mute Microphone' : 'Click to Unmute Microphone'}
          className={cn(
            'relative flex size-16 items-center justify-center rounded-full border-2 transition-all duration-300 md:size-[68px]',
            'backdrop-blur-xl focus-visible:ring-4 focus-visible:ring-cyan-400/40 focus-visible:outline-none',
            !isMicEnabled
              ? 'border-red-500/50 bg-red-950/30 text-red-400 shadow-[0_0_15px_rgba(239,68,68,0.25)] hover:bg-red-950/50'
              : isListening
                ? 'scale-105 border-cyan-300 bg-cyan-950/70 text-cyan-200 shadow-[0_0_30px_rgba(0,240,255,0.6)]'
                : isProcessing
                  ? 'border-blue-400 bg-blue-950/60 text-blue-200 shadow-[0_0_20px_rgba(59,130,246,0.5)]'
                  : 'border-cyan-400/60 bg-black/60 text-cyan-300 shadow-[0_0_20px_rgba(0,240,255,0.3)] hover:scale-105 hover:border-cyan-300 hover:shadow-[0_0_30px_rgba(0,240,255,0.5)]'
          )}
        >
          {isMicPending ? (
            <Loader2 className="size-6 animate-spin text-cyan-300" />
          ) : !isMicEnabled ? (
            <MicOff className="size-6 text-red-400" />
          ) : isProcessing ? (
            <Loader2 className="size-6 animate-spin text-blue-300" />
          ) : (
            <Mic
              className={cn(
                'size-6 transition-transform',
                isListening && 'scale-110 drop-shadow-[0_0_8px_#00f0ff]'
              )}
            />
          )}

          {/* Micro status notch */}
          <span
            className={cn(
              'absolute bottom-1 size-1 rounded-full shadow-[0_0_4px_currentColor]',
              !isMicEnabled
                ? 'bg-red-400 text-red-400'
                : isListening
                  ? 'animate-ping bg-cyan-300 text-cyan-300'
                  : 'bg-cyan-500 text-cyan-500'
            )}
          />
        </button>
      </div>

      {/* Right Control: Activity Panel HUD Toggle */}
      <button
        type="button"
        onClick={() => {
          onActionSound?.('click');
          onToggleActivity();
        }}
        aria-label="Toggle live activity execution panel"
        aria-expanded={isActivityOpen}
        aria-haspopup="dialog"
        title={isActivityOpen ? 'Close Activity Panel' : 'Open Live Activity'}
        className={cn(
          'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
          'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
          isActivityOpen
            ? 'border-cyan-400/80 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)]'
            : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
        )}
      >
        <Activity className={cn('size-4', hasActiveTask && 'animate-pulse text-cyan-400')} />
        {hasActiveTask && !isActivityOpen && (
          <span className="absolute -top-1 -right-1 flex size-2.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
            <span className="relative inline-flex size-2.5 rounded-full bg-cyan-500 shadow-[0_0_6px_#00f0ff]" />
          </span>
        )}
      </button>

      {/* Smart Reminders HUD Toggle */}
      {onToggleReminders && (
        <button
          type="button"
          onClick={() => {
            onActionSound?.('click');
            onToggleReminders();
          }}
          aria-label="Toggle Smart Reminders"
          aria-expanded={isRemindersOpen}
          aria-haspopup="dialog"
          title={isRemindersOpen ? 'Close Reminders Panel' : 'Open Smart Reminders'}
          className={cn(
            'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
            'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
            isRemindersOpen
              ? 'border-cyan-400/80 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)]'
              : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
          )}
        >
          <Bell className="size-4" />
          {pendingRemindersCount > 0 && !isRemindersOpen && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-cyan-500 font-mono text-[9px] font-bold text-black shadow-[0_0_6px_#00f0ff]">
              {pendingRemindersCount}
            </span>
          )}
        </button>
      )}

      {/* Task Manager HUD Toggle */}
      {onToggleTasks && (
        <button
          type="button"
          onClick={() => {
            onActionSound?.('click');
            onToggleTasks();
          }}
          aria-label="Toggle Task Manager"
          aria-expanded={isTasksOpen}
          aria-haspopup="dialog"
          title={isTasksOpen ? 'Close Task Manager' : 'Open Task Manager'}
          className={cn(
            'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
            'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
            isTasksOpen
              ? 'border-cyan-400/80 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)]'
              : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
          )}
        >
          <ListTodo className="size-4" />
          {pendingTasksCount > 0 && !isTasksOpen && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-teal-400 font-mono text-[9px] font-bold text-black shadow-[0_0_6px_#14b8a6]">
              {pendingTasksCount}
            </span>
          )}
        </button>
      )}

      {/* Neural Memory Core HUD Toggle */}
      {onToggleMemory && (
        <button
          type="button"
          onClick={() => {
            onActionSound?.('click');
            onToggleMemory();
          }}
          aria-label="Toggle Neural Memory Bank"
          aria-expanded={isMemoryOpen}
          aria-haspopup="dialog"
          title={isMemoryOpen ? 'Close Neural Memory Bank' : 'Open Neural Memory Bank'}
          className={cn(
            'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
            'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
            isMemoryOpen
              ? 'border-cyan-400/80 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)]'
              : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
          )}
        >
          <Brain className="size-4" />
          {memoryCount > 0 && !isMemoryOpen && (
            <span className="absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full bg-cyan-400 font-mono text-[9px] font-bold text-black shadow-[0_0_6px_#00f0ff]">
              {memoryCount}
            </span>
          )}
        </button>
      )}

      {/* Far Right Control: Browser Feed Mirror Toggle */}
      {onToggleBrowserFeed && (
        <button
          type="button"
          onClick={() => {
            onActionSound?.('click');
            onToggleBrowserFeed();
          }}
          aria-label="Toggle browser screen mirror"
          aria-expanded={isBrowserFeedOpen}
          aria-haspopup="dialog"
          title={isBrowserFeedOpen ? 'Hide Browser Mirror' : 'Show Browser Mirror'}
          className={cn(
            'relative flex size-11 items-center justify-center rounded-xl border transition-all duration-300',
            'backdrop-blur-md focus-visible:ring-2 focus-visible:ring-cyan-400 focus-visible:outline-none',
            isBrowserFeedOpen
              ? 'border-cyan-400/80 bg-cyan-950/60 text-cyan-200 shadow-[0_0_15px_rgba(0,240,255,0.25)]'
              : 'border-cyan-500/20 bg-black/40 text-slate-400 hover:border-cyan-500/40 hover:bg-cyan-950/20 hover:text-cyan-300'
          )}
        >
          <Globe className={cn('size-4', hasBrowserFeed && 'text-cyan-400')} />
          {hasBrowserFeed && !isBrowserFeedOpen && (
            <span className="absolute -top-1 -right-1 flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
            </span>
          )}
        </button>
      )}
    </div>
  );
}
