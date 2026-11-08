'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RoomEvent, Track } from 'livekit-client';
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
import { cn } from '@/lib/shadcn/utils';
import { type ActivityStep, JarvisActivityPanel } from './jarvis-activity-panel';
import { type BrowserFeedPayload, JarvisBrowserFeed } from './jarvis-browser-feed';
import { JarvisCommandInput } from './jarvis-command-input';
import { JarvisHeroOrb, type JarvisVisualState } from './jarvis-hero-orb';
import { JarvisQuickCommands } from './jarvis-quick-commands';
import { JarvisStatusHeadline } from './jarvis-status-headline';
import { JarvisSystemStatus } from './jarvis-system-status';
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
  const { playSfx, isSfxEnabled, toggleSfx } = useJarvisSfx();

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

  // Live browser feed state & auto-open ref
  const [browserFeed, setBrowserFeed] = useState<BrowserFeedPayload | null>(null);
  const hasAutoOpenedFeedRef = useRef(false);

  // Listen to LiveKit RTC custom data packets for the browser feed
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
      }
    };

    room.on(RoomEvent.DataReceived, handleDataReceived);
    return () => {
      room.off(RoomEvent.DataReceived, handleDataReceived);
    };
  }, [room]);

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
    </div>
  );
}
