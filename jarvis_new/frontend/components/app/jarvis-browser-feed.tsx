'use client';

import React, { useState } from 'react';
import { ExternalLink, Globe, Maximize2, Minimize2, Monitor, X } from 'lucide-react';
import { cn } from '@/lib/shadcn/utils';

export interface BrowserFeedPayload {
  action: string;
  url: string;
  title: string;
  image: string; // base64 data URI: data:image/jpeg;base64,...
  timestamp: number;
}

interface JarvisBrowserFeedProps {
  feed: BrowserFeedPayload | null;
  isOpen: boolean;
  onClose: () => void;
  className?: string;
}

export function JarvisBrowserFeed({ feed, isOpen, onClose, className }: JarvisBrowserFeedProps) {
  const [isExpanded, setIsExpanded] = useState(false);

  if (!isOpen || !feed) {
    return null;
  }

  const formatTimestamp = (ts: number) => {
    try {
      // Handle both second and millisecond timestamps safely
      const date = new Date(ts > 1e11 ? ts : ts * 1000);
      return date.toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const actionDisplay = feed.action.toUpperCase().replace('_', ' ');
  const isSafeUrl =
    Boolean(feed.url) && (feed.url.startsWith('https://') || feed.url.startsWith('http://'));

  return (
    <aside
      aria-label="Jarvis Browser Mirror"
      className={cn(
        'fixed z-40 transition-all duration-300 ease-out select-none',
        isExpanded
          ? 'inset-4 flex flex-col sm:inset-10'
          : 'right-4 bottom-28 max-h-[78vh] w-[92vw] sm:right-6 sm:w-[460px] md:w-[520px]',
        className
      )}
    >
      <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-black/85 shadow-[0_0_40px_rgba(0,240,255,0.18)] backdrop-blur-2xl">
        {/* Top Header Bar */}
        <div className="flex items-center justify-between border-b border-cyan-500/20 bg-cyan-950/40 px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2">
            <span className="relative flex size-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
              <span className="relative inline-flex size-2.5 rounded-full bg-cyan-400 shadow-[0_0_6px_#00f0ff]" />
            </span>
            <div className="flex items-center gap-1.5 font-mono text-xs font-semibold tracking-wider text-cyan-300">
              <Monitor className="size-3.5 text-cyan-400" />
              <span>JARVIS VIEWPORT</span>
            </div>
            <span className="rounded border border-cyan-500/30 bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
              {actionDisplay}
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setIsExpanded((prev) => !prev)}
              aria-label={isExpanded ? 'Minimize browser feed' : 'Maximize browser feed'}
              className="flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-cyan-500/10 hover:text-cyan-300"
            >
              {isExpanded ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close browser feed"
              className="flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-500/20 hover:text-red-400"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Cyber URL & Status Bar */}
        <div className="flex items-center gap-2 border-b border-cyan-500/15 bg-black/60 px-3.5 py-1.5 text-xs">
          <Globe className="size-3.5 shrink-0 text-cyan-400/80" />
          <span
            className="truncate font-mono text-[11px] text-slate-300 select-all"
            title={feed.url}
          >
            {feed.url || 'about:blank'}
          </span>
          {isSafeUrl && (
            <a
              href={feed.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Open URL in new tab"
              className="ml-auto flex size-6 shrink-0 items-center justify-center rounded text-slate-400 transition-colors hover:text-cyan-300"
            >
              <ExternalLink className="size-3" />
            </a>
          )}
        </div>

        {/* Viewport Image Container */}
        <div className="relative flex min-h-[220px] flex-1 items-center justify-center overflow-hidden bg-black/90">
          {/* Subtle Cyber Scanline Overlay */}
          <div className="pointer-events-none absolute inset-0 z-10 bg-[linear-gradient(to_bottom,transparent_50%,rgba(0,240,255,0.02)_51%)] bg-[length:100%_4px] opacity-70" />

          {/* HUD Corner Tech Brackets */}
          <span className="pointer-events-none absolute top-2 left-2 z-20 size-3 border-t-2 border-l-2 border-cyan-400/50" />
          <span className="pointer-events-none absolute top-2 right-2 z-20 size-3 border-t-2 border-r-2 border-cyan-400/50" />
          <span className="pointer-events-none absolute bottom-2 left-2 z-20 size-3 border-b-2 border-l-2 border-cyan-400/50" />
          <span className="pointer-events-none absolute right-2 bottom-2 z-20 size-3 border-r-2 border-b-2 border-cyan-400/50" />

          {/* Browser Snapshot Image */}
          {feed.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={feed.image}
              alt={feed.title ? `Browser viewport: ${feed.title}` : 'Jarvis live browser viewport'}
              className="h-full max-h-[65vh] w-full object-contain select-none"
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 p-8 text-center font-mono text-xs text-slate-500">
              <Monitor className="size-8 animate-pulse text-cyan-500/40" />
              <span>Awaiting browser frame...</span>
            </div>
          )}
        </div>

        {/* Bottom Metadata Footer */}
        <div className="flex items-center justify-between border-t border-cyan-500/15 bg-black/60 px-3.5 py-1.5 font-mono text-[10px] text-slate-400">
          <span className="max-w-[70%] truncate" title={feed.title}>
            {feed.title || 'Live Automation Feed'}
          </span>
          <span className="text-cyan-400/70">{formatTimestamp(feed.timestamp)}</span>
        </div>
      </div>
    </aside>
  );
}
