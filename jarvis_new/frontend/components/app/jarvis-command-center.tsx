'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RoomEvent, Track } from 'livekit-client';
import { Bell, Check, X } from 'lucide-react';
import {
  type TrackReference,
  useChat,
  useLocalParticipant,
  useRoomContext,
  useSessionContext,
  useSessionMessages,
  useTracks,
  useVoiceAssistant,
} from '@livekit/components-react';
import { useJarvisSfx } from '@/hooks/use-jarvis-sfx';
import type { Reminder } from '@/lib/reminders-db';
import { cn } from '@/lib/shadcn/utils';
import { type ActivityStep, JarvisActivityPanel } from './jarvis-activity-panel';
import { type BrowserFeedPayload, JarvisBrowserFeed } from './jarvis-browser-feed';
import { JarvisCommandInput } from './jarvis-command-input';
import { JarvisHeroOrb, type JarvisVisualState } from './jarvis-hero-orb';
import { JarvisMemoryPanel } from './jarvis-memory-panel';
import { JarvisQuickCommands } from './jarvis-quick-commands';
import { JarvisRemindersPanel } from './jarvis-reminders-panel';
import { JarvisStatusHeadline } from './jarvis-status-headline';
import { JarvisSystemStatus } from './jarvis-system-status';
import { JarvisTasksPanel } from './jarvis-tasks-panel';
import { JarvisTopNav } from './jarvis-top-nav';
import { JarvisTranscript } from './jarvis-transcript';
import { JarvisVisionPip } from './jarvis-vision-pip';
import { JarvisVoiceControls } from './jarvis-voice-controls';

export interface JarvisCommandCenterProps {
  audioVisualizerType?: 'bar' | 'wave' | 'grid' | 'radial' | 'aura';
  audioVisualizerColor?: `#${string}`;
  audioVisualizerColorShift?: number;
  supportsVideoInput?: boolean;
  supportsScreenShare?: boolean;
  onLogout?: () => void;
  onChangePassword?: () => void;
  className?: string;
}

export function JarvisCommandCenter({
  audioVisualizerType = 'aura',
  audioVisualizerColor = '#1fd5f9',
  audioVisualizerColorShift = 0.3,
  supportsVideoInput = true,
  supportsScreenShare = true,
  onLogout,
  onChangePassword,
  className,
}: JarvisCommandCenterProps) {
  const session = useSessionContext();
  const room = useRoomContext();
  const { localParticipant } = useLocalParticipant();
  const { messages } = useSessionMessages(session);
  const { send } = useChat();
  const { state: agentState } = useVoiceAssistant();
  const {
    playSfx,
    isSfxEnabled,
    toggleSfx,
    playReminderChime,
    isReminderSoundEnabled,
    toggleReminderSound,
    reminderVolume,
    setReminderVolume,
  } = useJarvisSfx();
  const playedReminderAlertsRef = useRef<Set<string>>(new Set());

  // Play subtle cybernetic chime when system connects online
  const prevConnectedRef = useRef(false);
  useEffect(() => {
    if (session.isConnected && !prevConnectedRef.current) {
      playSfx('online');
    }
    prevConnectedRef.current = session.isConnected;
  }, [session.isConnected, playSfx]);

  // Screen share tracks from LiveKit
  const [screenShareTrack] = useTracks([Track.Source.ScreenShare]);

  // Camera track reference helper
  const cameraPublication = localParticipant.getTrackPublication(Track.Source.Camera);
  const cameraTrack: TrackReference | undefined = useMemo(
    () =>
      cameraPublication
        ? {
            source: Track.Source.Camera,
            participant: localParticipant,
            publication: cameraPublication,
          }
        : undefined,
    [cameraPublication, localParticipant]
  );

  const isCameraActive = Boolean(cameraTrack && !cameraTrack.publication.isMuted);
  const isScreenShareActive = Boolean(screenShareTrack && !screenShareTrack.publication.isMuted);

  // Panels visibility state
  const [isTranscriptOpen, setIsTranscriptOpen] = useState(false);
  const [isActivityOpen, setIsActivityOpen] = useState(false);
  const [isBrowserFeedOpen, setIsBrowserFeedOpen] = useState(false);
  const [isRemindersOpen, setIsRemindersOpen] = useState(false);
  const [isTasksOpen, setIsTasksOpen] = useState(false);
  const [isMemoryOpen, setIsMemoryOpen] = useState(false);

  // Smart Reminders live alert and telemetry badge state
  const [activeAlertReminder, setActiveAlertReminder] = useState<Reminder | null>(null);
  const [pendingRemindersCount, setPendingRemindersCount] = useState<number>(0);
  const [pendingTasksCount, setPendingTasksCount] = useState<number>(0);
  const [memoryCount, setMemoryCount] = useState<number>(0);

  // Live browser feed state & auto-open ref
  const [browserFeed, setBrowserFeed] = useState<BrowserFeedPayload | null>(null);
  const hasAutoOpenedFeedRef = useRef(false);

  // Refresh pending reminders count
  const refreshPendingCount = useCallback(async () => {
    try {
      const res = await fetch('/api/reminders?view=pending');
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.reminders)) {
          setPendingRemindersCount(data.reminders.length);
        }
      }
    } catch {
      // Ignore background telemetry errors
    }
  }, []);

  // Refresh pending tasks count
  const refreshTasksCount = useCallback(async () => {
    try {
      const res = await fetch('/api/tasks?view=pending');
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.tasks)) {
          setPendingTasksCount(data.tasks.length);
        }
      }
    } catch {
      // Ignore background telemetry errors
    }
  }, []);

  // Refresh neural memories count
  const refreshMemoryCount = useCallback(async () => {
    try {
      const res = await fetch('/api/memory');
      if (res.ok) {
        const data = await res.json();
        if (data.ok && Array.isArray(data.memories)) {
          setMemoryCount(data.memories.length);
        }
      }
    } catch {
      // Ignore background telemetry errors
    }
  }, []);

  // Poll counts periodically
  useEffect(() => {
    refreshPendingCount();
    refreshTasksCount();
    refreshMemoryCount();
    const interval = setInterval(() => {
      refreshPendingCount();
      refreshTasksCount();
      refreshMemoryCount();
    }, 15000);
    return () => clearInterval(interval);
  }, [refreshPendingCount, refreshTasksCount, refreshMemoryCount]);

  // Request browser notification permission once
  useEffect(() => {
    if (typeof window !== 'undefined' && 'Notification' in window) {
      if (Notification.permission === 'default') {
        Notification.requestPermission().catch(() => {});
      }
    }
  }, []);

  // Listen to LiveKit RTC custom data packets for browser feed and reminders
  useEffect(() => {
    if (!room) return;

    const handleDataReceived = (
      payload: Uint8Array,
      _participant?: unknown,
      _kind?: unknown,
      topic?: string
    ) => {
      if (topic === 'jarvis.browser.feed') {
        try {
          const str = new TextDecoder().decode(payload);
          const data = JSON.parse(str) as BrowserFeedPayload;
          setBrowserFeed(data);
          // Auto-open on initial snapshot of a new automation task without overriding manual close
          if (!hasAutoOpenedFeedRef.current) {
            setIsBrowserFeedOpen(true);
            hasAutoOpenedFeedRef.current = true;
          }
        } catch (err) {
          console.error('Failed to parse jarvis.browser.feed packet:', err);
        }
      } else if (topic === 'jarvis.reminders') {
        try {
          const str = new TextDecoder().decode(payload);
          const data = JSON.parse(str);

          if (data.type === 'reminder_alert' && data.reminder) {
            const rem = data.reminder as Reminder;
            setActiveAlertReminder(rem);

            // Deduplicate reminder sound: play synthesized chime exactly once per reminder notification
            const alertKey = `${rem.id}-${data.timestamp || rem.last_notified_at || ''}`;
            if (!playedReminderAlertsRef.current.has(alertKey)) {
              playedReminderAlertsRef.current.add(alertKey);
              playReminderChime();
            }

            // Trigger Desktop Notification if permitted
            if (
              typeof window !== 'undefined' &&
              'Notification' in window &&
              Notification.permission === 'granted'
            ) {
              try {
                new Notification(`JARVIS Directive: ${rem.title}`, {
                  body: `${rem.category} · Priority: ${rem.priority}`,
                  icon: '/favicon.ico',
                });
              } catch (e) {
                console.debug('Desktop notification error:', e);
              }
            }
          }

          // Any reminder event updates badge count
          refreshPendingCount();
        } catch (err) {
          console.error('Failed to parse jarvis.reminders packet:', err);
        }
      } else if (topic === 'jarvis.tasks') {
        refreshTasksCount();
      } else if (topic === 'jarvis.memory') {
        refreshMemoryCount();
        playSfx('directive');
      }
    };

    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [
    room,
    playSfx,
    playReminderChime,
    refreshPendingCount,
    refreshTasksCount,
    refreshMemoryCount,
  ]);

  // Snooze active alert reminder
  const handleAlertSnooze = useCallback(
    async (minutes: number) => {
      if (!activeAlertReminder) return;
      try {
        await fetch(`/api/reminders/${activeAlertReminder.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'snooze', minutes }),
        });
        playSfx('directive');
      } catch (err) {
        console.error('Failed snoozing active alert:', err);
      } finally {
        setActiveAlertReminder(null);
        refreshPendingCount();
      }
    },
    [activeAlertReminder, playSfx, refreshPendingCount]
  );

  // Complete active alert reminder
  const handleAlertComplete = useCallback(async () => {
    if (!activeAlertReminder) return;
    try {
      await fetch(`/api/reminders/${activeAlertReminder.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'complete' }),
      });
      playSfx('success');
    } catch (err) {
      console.error('Failed completing active alert:', err);
    } finally {
      setActiveAlertReminder(null);
      refreshPendingCount();
    }
  }, [activeAlertReminder, playSfx, refreshPendingCount]);

  // Success / error transient states
  const [transientState, setTransientState] = useState<JarvisVisualState | null>(null);

  // Latest assistant message text for headlines and action steps
  const latestAssistantMessage = useMemo(
    () => messages.findLast((m) => !m.from?.isLocal)?.message ?? '',
    [messages]
  );

  // Latest user command
  const latestUserMessage = useMemo(
    () => messages.findLast((m) => m.from?.isLocal)?.message ?? '',
    [messages]
  );

  // Flag indicating a user command has been issued and we are awaiting the assistant's turn
  const isAwaitingAssistant = useMemo(() => {
    if (messages.length === 0) return false;
    const lastMsg = messages[messages.length - 1];
    return Boolean(lastMsg?.from?.isLocal);
  }, [messages]);

  // Reset auto-open flag on new user command
  useEffect(() => {
    if (isAwaitingAssistant) {
      hasAutoOpenedFeedRef.current = false;
    }
  }, [isAwaitingAssistant]);

  // Keyboard shortcut: dismiss open HUD panels on Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsTranscriptOpen(false);
        setIsActivityOpen(false);
        setIsBrowserFeedOpen(false);
        setIsRemindersOpen(false);
        setIsTasksOpen(false);
        setActiveAlertReminder(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Track state transitions: trigger brief 'complete' state when speaking finishes
  useEffect(() => {
    if (agentState === 'speaking') {
      if (transientState !== 'executing') {
        setTransientState('executing');
      }
    } else if (
      transientState === 'executing' &&
      (agentState === 'listening' || agentState === 'disconnected')
    ) {
      setTransientState('complete');
      playSfx('success');
      const timer = setTimeout(() => {
        setTransientState(null);
      }, 3500);
      return () => clearTimeout(timer);
    }
  }, [agentState, transientState, playSfx]);

  // Compute the current active visual state
  const visualState: JarvisVisualState = useMemo(() => {
    if (transientState) return transientState;
    if (isAwaitingAssistant && agentState !== 'speaking') {
      return 'processing';
    }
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
  }, [transientState, agentState, isAwaitingAssistant]);

  // Structured Activity Pipeline Steps based on real interaction lifecycle
  const activitySteps: ActivityStep[] = useMemo(() => {
    // If no interaction has occurred yet, return empty (idle pipeline)
    if (
      messages.length === 0 &&
      agentState !== 'listening' &&
      agentState !== 'thinking' &&
      agentState !== 'speaking'
    ) {
      return [];
    }

    const commandSnippet = latestUserMessage ? `"${latestUserMessage}"` : 'Voice Instruction';

    if (agentState === 'thinking' || isAwaitingAssistant) {
      return [
        {
          id: 'step-1',
          label: 'Understanding command',
          detail: commandSnippet,
          status: 'in_progress',
        },
        {
          id: 'step-2',
          label: 'Selecting execution tool',
          status: 'pending',
        },
        {
          id: 'step-3',
          label: 'Executing action',
          status: 'pending',
        },
      ];
    }

    if (agentState === 'speaking' || transientState === 'executing') {
      return [
        {
          id: 'step-1',
          label: 'Understood command',
          detail: commandSnippet,
          status: 'completed',
        },
        {
          id: 'step-2',
          label: 'Selected tool pipeline',
          status: 'completed',
        },
        {
          id: 'step-3',
          label: 'Executing action',
          detail: latestAssistantMessage || 'Browser automation in progress',
          status: 'in_progress',
        },
      ];
    }

    if (
      transientState === 'complete' ||
      (messages.length > 0 && agentState === 'listening' && !isAwaitingAssistant)
    ) {
      return [
        {
          id: 'step-1',
          label: 'Command received',
          detail: commandSnippet,
          status: 'completed',
        },
        {
          id: 'step-2',
          label: 'Tool execution verified',
          status: 'completed',
        },
        {
          id: 'step-3',
          label: 'Action completed',
          detail: latestAssistantMessage || 'Task completed successfully',
          status: 'completed',
        },
      ];
    }

    return [];
  }, [
    messages.length,
    agentState,
    transientState,
    latestUserMessage,
    latestAssistantMessage,
    isAwaitingAssistant,
  ]);

  const hasActiveTask = visualState === 'processing' || visualState === 'executing';

  // Handle command submission from text input
  const handleSendCommand = useCallback(
    async (text: string) => {
      playSfx('directive');
      await send(text);
      // Automatically keep transcript updated
    },
    [send, playSfx]
  );

  return (
    <div
      className={cn(
        'relative flex min-h-svh w-full flex-col justify-between overflow-x-hidden overflow-y-auto',
        className
      )}
    >
      {/* 1. TOP NAVIGATION */}
      <JarvisTopNav
        statusText="SYSTEM ONLINE"
        showDisconnect={session.isConnected}
        onDisconnect={session.end}
        onLogout={onLogout}
        onChangePassword={onChangePassword}
        isSfxEnabled={isSfxEnabled}
        onToggleSfx={toggleSfx}
        onToggleReminders={() => setIsRemindersOpen((prev) => !prev)}
        isRemindersOpen={isRemindersOpen}
        remindersCount={pendingRemindersCount}
        onToggleTasks={() => setIsTasksOpen((prev) => !prev)}
        isTasksOpen={isTasksOpen}
        tasksCount={pendingTasksCount}
        onToggleMemory={() => setIsMemoryOpen((prev) => !prev)}
        isMemoryOpen={isMemoryOpen}
        memoryCount={memoryCount}
      />

      {/* 2. MAIN CENTER HERO AREA */}
      <main className="relative z-10 flex flex-1 flex-col items-center justify-center px-4 py-3 sm:py-6">
        {/* Prominent Centered Hero Orb */}
        <JarvisHeroOrb
          forcedState={visualState}
          audioVisualizerType={audioVisualizerType}
          audioVisualizerColor={audioVisualizerColor}
          audioVisualizerColorShift={audioVisualizerColorShift}
        />

        {/* Dynamic Status Headline below Orb */}
        <JarvisStatusHeadline
          state={visualState}
          latestAgentText={latestAssistantMessage}
          className="mt-2 md:mt-3"
        />
      </main>

      {/* 3. BOTTOM CONTROL ZONE */}
      <section className="relative z-20 flex shrink-0 flex-col items-center gap-3 pb-3">
        {/* Custom Voice Controls (Large circular mic + HUD toggles) */}
        <JarvisVoiceControls
          visualState={visualState}
          isTranscriptOpen={isTranscriptOpen}
          isActivityOpen={isActivityOpen}
          isBrowserFeedOpen={isBrowserFeedOpen}
          hasBrowserFeed={Boolean(browserFeed)}
          isRemindersOpen={isRemindersOpen}
          onToggleReminders={() => setIsRemindersOpen((prev) => !prev)}
          pendingRemindersCount={pendingRemindersCount}
          isTasksOpen={isTasksOpen}
          onToggleTasks={() => setIsTasksOpen((prev) => !prev)}
          pendingTasksCount={pendingTasksCount}
          isMemoryOpen={isMemoryOpen}
          onToggleMemory={() => setIsMemoryOpen((prev) => !prev)}
          memoryCount={memoryCount}
          messageCount={messages.length}
          hasActiveTask={hasActiveTask}
          supportsVideoInput={supportsVideoInput}
          supportsScreenShare={supportsScreenShare}
          onActionSound={playSfx}
          onToggleTranscript={() => setIsTranscriptOpen((prev) => !prev)}
          onToggleActivity={() => setIsActivityOpen((prev) => !prev)}
          onToggleBrowserFeed={() => setIsBrowserFeedOpen((prev) => !prev)}
        />

        {/* Quick Protocol Directives / Command Chips */}
        <JarvisQuickCommands onExecute={handleSendCommand} disabled={!session.isConnected} />

        {/* Command Input Bar */}
        <JarvisCommandInput onSend={handleSendCommand} />

        {/* Subtle Bottom System Status Telemetry */}
        <JarvisSystemStatus visualState={visualState} />
      </section>

      {/* 4. SLIDE-OUT / DOCKED HUD PANELS */}
      {/* Live Optical / Screen Vision PiP Mirror */}
      <JarvisVisionPip
        cameraTrack={cameraTrack}
        screenShareTrack={screenShareTrack}
        isCameraActive={isCameraActive}
        isScreenShareActive={isScreenShareActive}
        onDisableCamera={() => {
          localParticipant.setCameraEnabled(false);
        }}
        onDisableScreenShare={() => {
          localParticipant.setScreenShareEnabled(false);
        }}
      />

      {/* Live Browser Screen Mirror */}
      <JarvisBrowserFeed
        feed={browserFeed}
        isOpen={isBrowserFeedOpen}
        onClose={() => setIsBrowserFeedOpen(false)}
      />

      {/* Conversation Transcript Log */}
      <JarvisTranscript
        messages={messages}
        agentState={agentState}
        isOpen={isTranscriptOpen}
        onClose={() => setIsTranscriptOpen(false)}
      />

      {/* Live Activity Pipeline Panel */}
      <JarvisActivityPanel
        steps={activitySteps}
        isOpen={isActivityOpen}
        onClose={() => setIsActivityOpen(false)}
      />

      {/* Smart Reminders Sliding HUD Panel */}
      <JarvisRemindersPanel
        isOpen={isRemindersOpen}
        onClose={() => {
          setIsRemindersOpen(false);
          refreshPendingCount();
        }}
        onActionSound={playSfx}
        isReminderSoundEnabled={isReminderSoundEnabled}
        onToggleReminderSound={toggleReminderSound}
        reminderVolume={reminderVolume}
        onChangeReminderVolume={setReminderVolume}
        onPreviewReminderChime={() => playReminderChime(reminderVolume)}
      />

      {/* Task Manager Sliding HUD Panel */}
      <JarvisTasksPanel
        isOpen={isTasksOpen}
        onClose={() => {
          setIsTasksOpen(false);
          refreshTasksCount();
        }}
        onActionSound={playSfx}
      />

      {/* Neural Memory Core Sliding HUD Panel */}
      <JarvisMemoryPanel
        isOpen={isMemoryOpen}
        onClose={() => {
          setIsMemoryOpen(false);
          refreshMemoryCount();
        }}
        onActionSound={playSfx}
      />

      {/* 5. LIVE REMINDER IN-APP HUD ALERT */}
      {activeAlertReminder && (
        <div className="animate-in slide-in-from-top-4 fixed top-20 right-4 z-60 w-full max-w-sm duration-300 md:right-8">
          <div className="relative rounded-2xl border border-cyan-400/60 bg-slate-950/95 p-4 shadow-[0_0_30px_rgba(0,240,255,0.3)] backdrop-blur-xl">
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-cyan-400 bg-cyan-950/60 text-cyan-300 shadow-[0_0_12px_#00f0ff]">
                  <Bell className="size-4.5 animate-bounce" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-[10px] font-bold tracking-wider text-cyan-400 uppercase">
                      REMINDER ALERT
                    </span>
                    <span className="py-0.2 rounded bg-cyan-950/80 px-1.5 font-mono text-[9px] text-cyan-300">
                      {activeAlertReminder.category}
                    </span>
                  </div>
                  <h4 className="font-mono text-sm font-bold text-slate-100">
                    {activeAlertReminder.title}
                  </h4>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveAlertReminder(null)}
                className="text-slate-500 hover:text-slate-300"
              >
                <X className="size-4" />
              </button>
            </div>

            {activeAlertReminder.description && (
              <p className="mt-2 font-mono text-xs text-slate-400">
                {activeAlertReminder.description}
              </p>
            )}

            <div className="mt-3.5 flex items-center justify-between border-t border-slate-800/80 pt-2.5">
              <div className="flex items-center gap-1">
                <span className="mr-1 font-mono text-[10px] text-slate-500">Snooze:</span>
                <button
                  type="button"
                  onClick={() => handleAlertSnooze(5)}
                  className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
                >
                  +5m
                </button>
                <button
                  type="button"
                  onClick={() => handleAlertSnooze(10)}
                  className="rounded border border-slate-800 bg-slate-900 px-2 py-1 font-mono text-[10px] text-slate-300 hover:border-cyan-400 hover:text-cyan-200"
                >
                  +10m
                </button>
              </div>

              <button
                type="button"
                onClick={handleAlertComplete}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/60 px-3 py-1 font-mono text-xs font-semibold text-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.2)] hover:border-emerald-400 hover:bg-emerald-950/90"
              >
                <Check className="size-3" />
                <span>COMPLETE</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
