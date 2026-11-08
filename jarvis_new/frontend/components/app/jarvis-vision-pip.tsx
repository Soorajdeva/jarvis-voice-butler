'use client';

import React from 'react';
import { Camera, Eye, Maximize2, Minimize2, Monitor, X } from 'lucide-react';
import { VideoTrack } from '@livekit/components-react';
import type { TrackReference } from '@livekit/components-react';
import { cn } from '@/lib/shadcn/utils';

interface JarvisVisionPipProps {
  cameraTrack?: TrackReference;
  screenShareTrack?: TrackReference;
  isCameraActive: boolean;
  isScreenShareActive: boolean;
  onDisableCamera?: () => void;
  onDisableScreenShare?: () => void;
  className?: string;
}

export function JarvisVisionPip({
  cameraTrack,
  screenShareTrack,
  isCameraActive,
  isScreenShareActive,
  onDisableCamera,
  onDisableScreenShare,
  className,
}: JarvisVisionPipProps) {
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [activeTab, setActiveTab] = React.useState<'camera' | 'screen'>('camera');

  // Sync activeTab when one mode is activated
  React.useEffect(() => {
    if (isScreenShareActive && !isCameraActive) {
      setActiveTab('screen');
    } else if (isCameraActive && !isScreenShareActive) {
      setActiveTab('camera');
    }
  }, [isCameraActive, isScreenShareActive]);

  const hasAnyVision = isCameraActive || isScreenShareActive;

  if (!hasAnyVision) {
    return null;
  }

  const selectedTrack =
    activeTab === 'screen' ? screenShareTrack || cameraTrack : cameraTrack || screenShareTrack;

  const currentLabel = activeTab === 'screen' ? 'DESKTOP LENS' : 'OPTICAL CAM';

  return (
    <aside
      aria-label="Jarvis Vision Lens Mirror"
      className={cn(
        'fixed z-40 transition-all duration-300 ease-out select-none',
        isExpanded
          ? 'inset-4 flex flex-col sm:inset-10'
          : 'bottom-28 left-4 max-h-[78vh] w-[92vw] sm:left-6 sm:w-[380px] md:w-[420px]',
        className
      )}
    >
      <div className="flex flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-black/85 shadow-[0_0_35px_rgba(0,240,255,0.2)] backdrop-blur-2xl">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between border-b border-cyan-500/20 bg-cyan-950/40 px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
            </span>
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-cyan-300">
              <Eye className="size-3.5 text-cyan-400" />
              <span>{currentLabel}</span>
            </div>
            <span className="rounded border border-cyan-500/30 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              STREAMING TO GEMINI
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? 'Minimize vision window' : 'Maximize vision window'}
              className="flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-cyan-500/10 hover:text-cyan-300"
            >
              {isExpanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                if (activeTab === 'screen' && onDisableScreenShare) {
                  onDisableScreenShare();
                } else if (onDisableCamera) {
                  onDisableCamera();
                }
              }}
              aria-label="Stop vision feed"
              title="Stop vision stream"
              className="flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-500/20 hover:text-red-400"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Video Viewport Area */}
        <div className="relative flex min-h-[220px] items-center justify-center overflow-hidden bg-black/90">
          {/* Subtle Cyber Scanlines Overlay */}
          <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_bottom,transparent_50%,rgba(0,240,255,0.03)_51%)] bg-[length:100%_4px] opacity-75" />

          {/* HUD Corner Tech Brackets */}
          <span className="pointer-events-none absolute top-2 left-2 z-20 size-3 border-t-2 border-l-2 border-cyan-400/50" />
          <span className="pointer-events-none absolute top-2 right-2 z-20 size-3 border-t-2 border-r-2 border-cyan-400/50" />
          <span className="pointer-events-none absolute bottom-2 left-2 z-20 size-3 border-b-2 border-l-2 border-cyan-400/50" />
          <span className="pointer-events-none absolute right-2 bottom-2 z-20 size-3 border-r-2 border-b-2 border-cyan-400/50" />

          {/* Render Active LiveKit Video Track */}
          {selectedTrack ? (
            <VideoTrack
              trackRef={selectedTrack}
              className={cn(
                'w-full object-contain select-none',
                isExpanded ? 'h-full max-h-[75vh]' : 'max-h-[260px]'
              )}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center font-mono text-xs text-slate-500">
              <Eye className="size-8 animate-pulse text-cyan-500/40" />
              <span>Vision feed initializing...</span>
            </div>
          )}
        </div>

        {/* Bottom Switcher & Controls */}
        <div className="flex items-center justify-between border-t border-cyan-500/15 bg-black/60 px-3 py-1.5 font-mono text-xs">
          <div className="flex items-center gap-1.5">
            {isCameraActive && (
              <button
                type="button"
                onClick={() => setActiveTab('camera')}
                className={cn(
                  'flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors',
                  activeTab === 'camera'
                    ? 'border border-cyan-400/40 bg-cyan-950/70 text-cyan-300 shadow-[0_0_8px_rgba(0,240,255,0.2)]'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <Camera className="size-3" />
                <span>Webcam</span>
              </button>
            )}

            {isScreenShareActive && (
              <button
                type="button"
                onClick={() => setActiveTab('screen')}
                className={cn(
                  'flex items-center gap-1 rounded px-2 py-0.5 text-[11px] transition-colors',
                  activeTab === 'screen'
                    ? 'border border-cyan-400/40 bg-cyan-950/70 text-cyan-300 shadow-[0_0_8px_rgba(0,240,255,0.2)]'
                    : 'text-slate-400 hover:text-slate-200'
                )}
              >
                <Monitor className="size-3" />
                <span>Screen</span>
              </button>
            )}
          </div>

          <span className="text-[10px] text-cyan-400/70">
            {activeTab === 'screen' ? 'DISPLAY MIRROR ACTIVE' : 'CAM OPTICS ONLINE'}
          </span>
        </div>
      </div>
    </aside>
  );
}
