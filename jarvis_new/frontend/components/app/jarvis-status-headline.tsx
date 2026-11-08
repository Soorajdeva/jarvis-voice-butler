'use client';

import React from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/shadcn/utils';
import type { JarvisVisualState } from './jarvis-hero-orb';

interface JarvisStatusHeadlineProps {
  state: JarvisVisualState;
  customHeadline?: string;
  latestAgentText?: string;
  className?: string;
}

export function JarvisStatusHeadline({
  state,
  customHeadline,
  latestAgentText,
  className,
}: JarvisStatusHeadlineProps) {
  // Determine dynamic headline text
  const headline = React.useMemo(() => {
    if (customHeadline) return customHeadline;

    // If agent is speaking or executing and provided a message, pick a clean summary
    if ((state === 'executing' || state === 'complete') && latestAgentText) {
      const clean = latestAgentText.trim();
      // If it's a short crisp sentence, show it
      if (clean.length > 0 && clean.length <= 60) {
        return clean;
      }
      // If longer, extract first sentence or clean summary
      const firstSentence = clean.split(/[.\n]/)[0];
      if (firstSentence && firstSentence.length <= 60) {
        return firstSentence;
      }
    }

    switch (state) {
      case 'listening':
        return 'Listening to your command...';
      case 'processing':
        return 'Processing request...';
      case 'executing':
        return 'Executing action...';
      case 'complete':
        return 'Task completed.';
      case 'failed':
        return 'Action could not be completed.';
      case 'ready':
      default:
        return 'How can I assist you today, Sir?';
    }
  }, [state, customHeadline, latestAgentText]);

  return (
    <div
      className={cn(
        'flex min-h-[4rem] flex-col items-center justify-center px-4 text-center',
        className
      )}
    >
      <AnimatePresence mode="wait">
        <motion.h2
          key={headline}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="max-w-xl text-lg font-normal tracking-wide text-balance text-slate-100 drop-shadow-[0_2px_12px_rgba(0,0,0,0.8)] sm:text-xl md:text-2xl"
        >
          {headline}
        </motion.h2>
      </AnimatePresence>

      {/* Subtle indicator sub-line */}
      <span className="mt-1 font-mono text-[11px] tracking-widest text-cyan-400/60 uppercase">
        {state === 'ready'
          ? 'Voice Uplink Active'
          : state === 'listening'
            ? 'Capturing Audio Input'
            : state === 'processing'
              ? 'Analyzing Intent'
              : state === 'executing'
                ? 'Autonomous Execution'
                : state === 'complete'
                  ? 'Ready For Next Command'
                  : 'Standing By'}
      </span>
    </div>
  );
}
